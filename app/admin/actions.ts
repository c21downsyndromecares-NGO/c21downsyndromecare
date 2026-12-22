"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { getAdminModule, roleCanAccess } from "@/lib/admin-cms";
import { isAllowedImage } from "@/lib/admin-media";
import { validateAdminRecord } from "@/lib/admin-validation";
import { getAdminSession } from "@/lib/admin-auth";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { sendApplicationConfirmation, sendDonationReceipt } from "@/lib/email";

export type AdminAuthState = { error?: string; success?: string };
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
  if (error) return { error: "Sign-in failed. Check your credentials or contact the C21 administrator." };
  redirect("/admin");
}

export async function signOutAdmin(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error("Could not sign out. Please close this browser session and contact C21 support.");
  }
  redirect("/");
}

export async function saveAdminRecord(_previous: AdminAuthState, formData: FormData): Promise<AdminAuthState> {
  const moduleId = String(formData.get("_module") ?? "");
  const cmsModule = getAdminModule(moduleId);
  if (!cmsModule?.fields || !cmsModule.writeRoles) return { error: "This content type cannot be edited here." };
  const session = await getAdminSession();
  if (!session) return { error: "Your administrator session has expired. Sign in again." };
  if (!roleCanAccess(session.role, cmsModule.writeRoles)) return { error: "Your assigned role cannot edit this content." };

  const validation = validateAdminRecord(cmsModule, formData);
  if (!validation.ok) return { error: validation.error };

  const recordId = String(formData.get("_id") ?? "");
  const tracksAuthor = ["pages", "page-sections", "programs", "stories", "events", "resources", "site-settings", "donation-plans"].includes(cmsModule.id);
  const writeValues = {
    ...validation.values,
    ...(tracksAuthor ? { updated_by: session.user.id, ...(!recordId ? { created_by: session.user.id } : {}) } : {}),
  };
  const query = session.supabase.from(cmsModule.table);
  const { error } = recordId
    ? await query.update(writeValues).eq("id", recordId)
    : await query.insert(writeValues);
  if (error) return { error: "The record was not saved. Check the entry and your role, then try again." };
  revalidatePath("/admin");
  revalidatePath(`/admin/${cmsModule.id}`);
  revalidatePath("/");
  return { success: recordId ? "Changes saved." : "Record created." };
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

export async function uploadMedia(_previous: AdminAuthState, formData: FormData): Promise<AdminAuthState> {
  const session = await getAdminSession();
  if (!session || !roleCanAccess(session.role, ["owner", "admin", "editor"])) return { error: "An authorised content editor must sign in to upload media." };
  const file = formData.get("file");
  const altText = String(formData.get("alt_text") ?? "").trim();
  const caption = String(formData.get("caption") ?? "").trim();
  const decorative = formData.get("decorative") === "on";
  if (!(file instanceof File)) return { error: "Choose an image no larger than 5 MB." };
  const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  const extension = extensions[file.type];
  if (!extension) return { error: "Only JPEG, PNG and WebP images are accepted." };
  const signature = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!isAllowedImage(file.type, file.size, signature)) return { error: "The image type or file signature is not supported, or the file exceeds 5 MB." };
  if (!decorative && altText.length < 1) return { error: "Add meaningful alt text or mark the image decorative." };
  if (altText.length > 300 || caption.length > 500) return { error: "Alt text or caption is too long." };
  const storagePath = `${session.user.id}/${randomUUID()}.${extension}`;
  const { error: uploadError } = await session.supabase.storage.from("c21-media").upload(storagePath, file, {
    contentType: file.type,
    upsert: false,
  });
  if (uploadError) return { error: "The image could not be uploaded. Check storage configuration and your content role." };
  const { error: metadataError } = await session.supabase.from("media_assets").insert({
    storage_path: storagePath,
    mime_type: file.type,
    alt_text: decorative ? "" : altText,
    caption,
    decorative,
    uploaded_by: session.user.id,
    published: false,
  });
  if (metadataError) {
    const { error: cleanupError } = await session.supabase.storage.from("c21-media").remove([storagePath]);
    if (cleanupError) return { error: "Media metadata could not be saved and the uploaded file needs administrator cleanup." };
    return { error: "Media metadata could not be saved; the uploaded file was removed." };
  }
  revalidatePath("/admin/media");
  return { success: "Image uploaded privately. Add consent metadata before publication." };
}

export async function saveMediaConsent(_previous: AdminAuthState, formData: FormData): Promise<AdminAuthState> {
  const session = await getAdminSession();
  const id = String(formData.get("id") ?? "");
  const consentId = String(formData.get("consent_record_id") ?? "").trim();
  const altText = String(formData.get("alt_text") ?? "").trim();
  const caption = String(formData.get("caption") ?? "").trim();
  const decorative = formData.get("decorative") === "on";
  if (!session || !roleCanAccess(session.role, ["owner", "admin", "editor"])) return { error: "Your role cannot edit media." };
  if (!z.uuid().safeParse(id).success || !decorative && !altText || altText.length > 300 || caption.length > 500) return { error: "Provide valid media metadata and meaningful alt text." };
  const { error } = await session.supabase.from("media_assets").update({
    consent_record_id: consentId || null, alt_text: decorative ? "" : altText, decorative, caption,
  }).eq("id", id);
  if (error) return { error: "Media metadata could not be updated. Verify the consent record exists." };
  revalidatePath("/admin/media");
  return { success: "Media metadata saved. The object remains private until separately approved for publication." };
}

export async function setMediaPublished(_previous: AdminAuthState, formData: FormData): Promise<AdminAuthState> {
  const session = await getAdminSession();
  const id = String(formData.get("id") ?? "");
  const published = formData.get("published") === "true";
  if (!session || !roleCanAccess(session.role, ["owner", "admin", "editor"])) return { error: "Your role cannot publish media." };
  if (!z.uuid().safeParse(id).success) return { error: "Select a valid media item." };
  const { error } = await session.supabase.from("media_assets").update({ published }).eq("id", id);
  if (error) return { error: "Media was not published. Active publication and guardian consent are required." };
  revalidatePath("/admin/media");
  revalidatePath("/");
  return { success: published ? "Media published with consent verification." : "Media unpublished." };
}

export async function retryEmailJob(_previous: AdminAuthState, formData: FormData): Promise<AdminAuthState> {
  const session = await getAdminSession();
  const jobId = String(formData.get("id") ?? "");
  if (!session || !roleCanAccess(session.role, ["owner", "admin", "finance"])) return { error: "Your role cannot manage email delivery." };
  if (!z.uuid().safeParse(jobId).success) return { error: "Select a valid email job." };
  const service = createSupabaseAdminClient();
  if (!service) return { error: "The server-side email worker is not configured." };
  if (!process.env.RESEND_API_KEY || !process.env.C21_RECEIPT_FROM || !process.env.NEXT_PUBLIC_SITE_URL) {
    return { error: "Resend and the C21 sender are not configured; the job remains queued." };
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
      .select("reference,amount_kobo").eq("id", job.donation_id).maybeSingle();
    if (donationError || !donation) return { error: "The donation receipt could not be reconciled." };
    const { data: claimed, error } = await service.rpc("claim_donation_receipt", { p_reference: donation.reference });
    if (error) return { error: "The donation receipt job could not be claimed." };
    const claimedJob = claimed[0];
    if (!claimedJob) return { error: "The receipt was already claimed or is not retryable." };
    try { sent = await sendDonationReceipt(claimedJob.email, claimedJob.amount_kobo, donation.reference); } catch { sent = false; }
    const { error: updateError } = await service.from("email_jobs").update({
      status: sent ? "sent" : "failed",
      sent_at: sent ? new Date().toISOString() : null,
      last_error: sent ? null : "Resend delivery failed.",
    }).eq("id", claimedJob.job_id);
    if (updateError) return { error: "Delivery was attempted but receipt status could not be saved." };
  } else {
    return { error: "This email type does not have a supported retry workflow." };
  }

  revalidatePath("/admin/email-jobs");
  return sent ? { success: "Email delivery completed." } : { error: "Delivery failed; the job is available for retry within its limit." };
}
