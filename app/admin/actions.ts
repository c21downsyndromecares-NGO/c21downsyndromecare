"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getAdminModule, roleCanAccess } from "@/lib/admin-cms";
import { validateAdminRecord } from "@/lib/admin-validation";
import { formatDatabaseError } from "@/lib/action-result";
import { getAdminSession } from "@/lib/admin-auth";
import { clearAdminActivity, markAdminActivity, readAdminCookies } from "@/lib/admin-session-cookies.server";
import { resumePath, safeAdminPath } from "@/lib/admin-session-policy";
import { applyMediaConsent } from "@/lib/media-consent.server";
import { createSupabaseAdminClient, createSupabaseAdminConsoleClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { sendApplicationConfirmation, sendDonationReceipt } from "@/lib/email";
import { deliverCancellationJob } from "@/lib/subscription-cancellation.server";

export type AdminAuthState = { ok?: boolean; error?: string; success?: string; fields?: Record<string, string>; attempt?: number };
const credentialsSchema = z.object({ email: z.email().max(254), password: z.string().min(1).max(256) });

export async function signInAdmin(_previous: AdminAuthState, formData: FormData): Promise<AdminAuthState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Enter a valid email address and password." };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "Supabase authentication is not configured." };
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Sign-in failed. Check your credentials or contact the Chromosome 21 Down Syndrome Care Foundation administrator." };
  const resume = resumePath((await readAdminCookies()).resume);
  await markAdminActivity(resume);
  redirect(resume ?? "/admin");
}

// Called after the browser completes a passkey sign-in. The session cookie is verified server-side before the activity window starts;
// getAdminSession still runs on every admin request and accepts aal2 or a passkey-established session.
export async function completePasskeySignIn(): Promise<{ error?: string; redirectTo?: string }> {
  const supabase = await createSupabaseAdminConsoleClient();
  if (!supabase) return { error: "Supabase authentication is not configured." };
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { error: "Passkey sign-in could not be confirmed. Try again or use your password." };
  const { data: role } = await supabase.from("admin_roles").select("role").eq("user_id", user.id).maybeSingle();
  if (!role) {
    await supabase.auth.signOut();
    return { error: "This passkey is not linked to an administrator account." };
  }
  const resume = resumePath((await readAdminCookies()).resume);
  await markAdminActivity(resume);
  return { redirectTo: resume ?? "/admin" };
}

// Ends an idle session but remembers the screen so a prompt sign-in continues from it.
export async function expireAdminSession(path: string): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (supabase) await supabase.auth.signOut();
  const safe = safeAdminPath(path);
  if (safe) await markAdminActivity(safe);
  await clearAdminActivity(true);
}

export async function signOutAdmin(): Promise<void> {
  await clearAdminActivity(false);
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error("Could not sign out. Please close this browser session and contact Chromosome 21 Down Syndrome Care Foundation support.");
  }
  redirect("/");
}

export async function saveAdminRecord(_previous: AdminAuthState, formData: FormData): Promise<AdminAuthState> {
  const fields: Record<string, string> = {};
  for (const [key, value] of formData.entries()) if (typeof value === "string" && !key.startsWith("_") && !key.startsWith("$")) fields[key] = value;
  const attempt = (_previous.attempt ?? 0) + 1;
  const fail = (error: string): AdminAuthState => ({ ok: false, error, fields, attempt });
  const moduleId = String(formData.get("_module") ?? "");
  const cmsModule = getAdminModule(moduleId);
  if (!cmsModule?.fields || !cmsModule.writeRoles) return fail("This content type cannot be edited here.");
  const session = await getAdminSession();
  if (!session) return fail("Your administrator session has expired. Sign in again.");
  if (!roleCanAccess(session.role, cmsModule.writeRoles)) return fail("Your assigned role cannot edit this content.");

  const validation = validateAdminRecord(cmsModule, formData);
  if (!validation.ok) return fail(validation.error);

  const recordId = String(formData.get("_id") ?? "");
  const tracksAuthor = ["pages", "page-sections", "programs", "stories", "events", "resources", "site-settings", "donation-plans", "volunteer-profiles"].includes(cmsModule.id);
  const writeValues = {
    ...validation.values,
    ...(tracksAuthor ? { updated_by: session.user.id, ...(!recordId ? { created_by: session.user.id } : {}) } : {}),
  };
  // Volunteer portraits: consent confirmed + photo = consent record and publication in the same save (idempotent if retried).
  let portraitNote = "";
  const person = validation.values as Record<string, unknown>;
  if (cmsModule.id === "volunteer-profiles" && person.consent_confirmed === true && typeof person.media_asset_id === "string") {
    const consent = await applyMediaConsent(session, {
      mediaId: person.media_asset_id, subjectName: String(person.name ?? ""), purpose: "Volunteer carousel (name and photo)", publish: person.published === true,
    });
    if (!consent.ok) return fail(`The portrait could not be published: ${consent.error} Nothing was saved.`);
    portraitNote = person.published === true ? " Portrait consent recorded and published." : " Portrait consent recorded; it stays private until the volunteer is shown publicly.";
  }
  const query = session.supabase.from(cmsModule.table);
  const { error } = recordId
    ? await query.update(writeValues).eq("id", recordId)
    : await query.insert(writeValues);
  if (error) return fail(formatDatabaseError(error));
  revalidatePath("/admin");
  revalidatePath(`/admin/${cmsModule.id}`);
  revalidatePath("/");
  if (cmsModule.id === "volunteer-profiles") { revalidatePath("/about"); revalidatePath("/admin/media"); }
  return { ok: true, success: `${recordId ? "Changes saved." : "Record created."}${portraitNote}`, attempt };
}

export async function archiveAdminRecord(_previous: AdminAuthState, formData: FormData): Promise<AdminAuthState> {
  const cmsModule = getAdminModule(String(formData.get("_module") ?? ""));
  const recordId = String(formData.get("_id") ?? "");
  if (!cmsModule?.canArchive || !cmsModule.writeRoles || !recordId) return { error: "The record could not be archived." };
  const session = await getAdminSession();
  if (!session || !roleCanAccess(session.role, cmsModule.writeRoles)) return { error: "Your role does not permit this action." };
  const values = cmsModule.id === "donation-tiers" || cmsModule.id === "donation-plans"
    ? { enabled: false }
    : { status: "archived", ...(cmsModule.id === "stories" ? { published_at: null } : {}) };
  const { error } = await session.supabase.from(cmsModule.table).update(values).eq("id", recordId);
  if (error) return { error: "The record was not archived. It may be linked to other records." };
  revalidatePath(`/admin/${cmsModule.id}`);
  revalidatePath("/");
  return { success: "Record safely archived or disabled." };
}

export async function updateAdminWorkflow(_previous: AdminAuthState, formData: FormData): Promise<AdminAuthState> {
  const cmsModule = getAdminModule(String(formData.get("_module") ?? ""));
  const recordId = String(formData.get("_id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!cmsModule?.workflowStatuses || !recordId || !cmsModule.workflowStatuses.includes(status)) return { error: "Choose a valid workflow status." };
  const session = await getAdminSession();
  if (!session || !roleCanAccess(session.role, cmsModule.readRoles)) return { error: "Your role does not permit this review." };
  const values = cmsModule.id === "enrollments"
    ? { status, reviewed_by: session.user.id, reviewed_at: new Date().toISOString() }
    : { status };
  const { error } = await session.supabase.from(cmsModule.table).update(values).eq("id", recordId);
  if (error) return { error: "The status was not saved. Confirm that your role can review this record." };
  revalidatePath(`/admin/${cmsModule.id}`);
  return { success: "Review status updated." };
}

export async function retryEmailJob(_previous: AdminAuthState, formData: FormData): Promise<AdminAuthState> {
  const session = await getAdminSession();
  const jobId = String(formData.get("id") ?? "");
  if (!session || !roleCanAccess(session.role, ["owner", "admin", "finance"])) return { error: "Your role cannot manage email delivery." };
  if (!z.uuid().safeParse(jobId).success) return { error: "Select a valid email job." };
  const service = createSupabaseAdminClient();
  if (!service) return { error: "The server-side email worker is not configured." };
  if (!process.env.RESEND_API_KEY || !process.env.C21_RECEIPT_FROM || !process.env.NEXT_PUBLIC_SITE_URL) {
    return { error: "Resend and the Chromosome 21 Down Syndrome Care Foundation sender are not configured; the job remains queued." };
  }
  const { data: job, error: lookupError } = await service.from("email_jobs")
    .select("id,donation_id,job_type,recipient,payload,status,attempts,max_attempts")
    .eq("id", jobId).maybeSingle();
  if (lookupError || !job) return { error: "The email job could not be loaded." };
  if (!["queued", "failed"].includes(job.status) || job.attempts >= job.max_attempts) {
    return { error: "This email job is already processing or has reached its retry limit." };
  }

  let sent = false;
  if (job.job_type === "application_confirmation" && job.recipient) {
    const { data: claimed, error } = await service.rpc("claim_email_job", { p_job_id: job.id });
    if (error) return { error: "The email job could not be claimed." };
    const claimedJob = claimed[0];
    if (!claimedJob) return { error: "The email job was already claimed or is not retryable." };
    const payload = claimedJob.payload && typeof claimedJob.payload === "object" && !Array.isArray(claimedJob.payload)
      ? claimedJob.payload
      : {};
    try {
      sent = await sendApplicationConfirmation(
        claimedJob.recipient,
        typeof payload.name === "string" ? payload.name : "there",
        typeof payload.kind === "string" ? payload.kind : "inquiry",
        process.env.NEXT_PUBLIC_SITE_URL,
        claimedJob.id,
      );
    } catch { sent = false; }
    const { error: finishError } = await service.rpc("finish_email_job", {
      p_job_id: claimedJob.id,
      p_sent: sent,
      p_error: sent ? null : "Resend delivery failed.",
    });
    if (finishError) return { error: "Delivery was attempted but job status could not be updated." };
  } else if (job.job_type === "donation_receipt" && job.donation_id) {
    const { data: donation, error: donationError } = await service.from("donations")
      .select("reference,amount_kobo,currency").eq("id", job.donation_id).maybeSingle();
    if (donationError || !donation) return { error: "The donation receipt could not be reconciled." };
    const { data: claimed, error } = await service.rpc("claim_donation_receipt", { p_reference: donation.reference });
    if (error) return { error: "The donation receipt job could not be claimed." };
    const claimedJob = claimed[0];
    if (!claimedJob) return { error: "The receipt was already claimed or is not retryable." };
    try { sent = await sendDonationReceipt(claimedJob.email, claimedJob.amount_kobo, donation.reference, null, donation.currency); } catch { sent = false; }
    const { error: updateError } = await service.from("email_jobs").update({
      status: sent ? "sent" : "failed",
      sent_at: sent ? new Date().toISOString() : null,
      last_error: sent ? null : "Resend delivery failed.",
    }).eq("id", claimedJob.job_id);
    if (updateError) return { error: "Delivery was attempted but receipt status could not be saved." };
  } else if (job.job_type === "subscription_cancellation" && job.recipient) {
    sent = await deliverCancellationJob(job.id).catch(() => false);
  } else {
    return { error: "This email type does not have a supported retry workflow." };
  }

  revalidatePath("/admin/email-jobs");
  return sent ? { success: "Email delivery completed." } : { error: "Delivery failed; the job is available for retry within its limit." };
}

export async function deleteAdminRecord(_previous: AdminAuthState, formData: FormData): Promise<AdminAuthState> {
  const cmsModule = getAdminModule(String(formData.get("_module") ?? ""));
  const recordId = String(formData.get("_id") ?? "");
  if (!cmsModule?.canDelete || !cmsModule.writeRoles || !z.uuid().safeParse(recordId).success) return { error: "The record could not be deleted." };
  const session = await getAdminSession();
  if (!session || !roleCanAccess(session.role, cmsModule.writeRoles)) return { error: "Your role does not permit this action." };
  const { error } = await session.supabase.from(cmsModule.table).delete().eq("id", recordId);
  if (error) return { error: "The record was not deleted. Check your role and try again." };
  revalidateVolunteerPages(cmsModule.id);
  return { success: "Record deleted." };
}

export async function moveAdminRecord(_previous: AdminAuthState, formData: FormData): Promise<AdminAuthState> {
  const cmsModule = getAdminModule(String(formData.get("_module") ?? ""));
  const recordId = String(formData.get("_id") ?? "");
  const direction = String(formData.get("direction") ?? "");
  if (cmsModule?.id !== "volunteer-profiles" || !cmsModule.writeRoles || !z.uuid().safeParse(recordId).success || !["up", "down"].includes(direction)) {
    return { error: "The record could not be moved." };
  }
  const session = await getAdminSession();
  if (!session || !roleCanAccess(session.role, cmsModule.writeRoles)) return { error: "Your role does not permit this action." };
  const { data, error } = await session.supabase.from(cmsModule.table).select("id,sort_order")
    .order("sort_order", { ascending: true }).order("created_at", { ascending: true });
  if (error || !data) return { error: "The order could not be loaded." };
  const ids = data.map((row) => row.id);
  const index = ids.indexOf(recordId);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= ids.length) return { error: "This record cannot move further." };
  [ids[index], ids[target]] = [ids[target], ids[index]];
  const results = await Promise.all(ids.map((id, position) => {
    const current = data.find((row) => row.id === id);
    return current?.sort_order === position
      ? Promise.resolve({ error: null })
      : session.supabase.from(cmsModule.table).update({ sort_order: position, updated_by: session.user.id }).eq("id", id);
  }));
  if (results.some((result) => result.error)) return { error: "The new order was not saved." };
  revalidateVolunteerPages(cmsModule.id);
  return { success: "Order updated." };
}

function revalidateVolunteerPages(moduleId: string) {
  revalidatePath(`/admin/${moduleId}`);
  if (moduleId === "volunteer-profiles") { revalidatePath("/"); revalidatePath("/about"); }
}
