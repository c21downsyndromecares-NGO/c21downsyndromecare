import "server-only";
import { createSupabaseAdminClient, createSupabaseAdminConsoleClient } from "@/lib/supabase/server";
import { decideAdminAccess } from "@/lib/admin-mfa";
import { sendSubscriptionCancellation } from "@/lib/email";
import {
  cancelAdminRoles, cancelSubscription, createPaystackSubscriptionClient,
  type CancelActor, type CancelDeps, type CancelResult,
} from "@/lib/subscription-cancellation";

export async function resolveCancelActor(): Promise<CancelActor | null> {
  const supabase = await createSupabaseAdminConsoleClient();
  if (!supabase) return null;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  const { data: adminRole } = await supabase.from("admin_roles").select("role").eq("user_id", user.id).maybeSingle();
  if (adminRole && (cancelAdminRoles as readonly string[]).includes(adminRole.role)) {
    // Admin privileges need aal2 or a passkey session; an aal1 admin gets no access at all, not even donor-level fallback.
    const { data: levels, error: levelError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (levelError || decideAdminAccess(levels) !== "allow") return null;
    return { kind: "admin", userId: user.id, role: adminRole.role };
  }
  return { kind: "donor", userId: user.id, email: user.email ?? null, emailVerified: Boolean(user.email_confirmed_at) };
}

export async function deliverCancellationJob(jobId: string): Promise<boolean> {
  const service = createSupabaseAdminClient();
  if (!service) return false;
  const { data: claimed, error } = await service.rpc("claim_email_job", { p_job_id: jobId });
  const job = claimed?.[0];
  if (error || !job || !job.recipient) return false;
  let sent = false;
  try { sent = await sendSubscriptionCancellation(job.recipient, job.id); } catch { sent = false; }
  await service.rpc("finish_email_job", { p_job_id: job.id, p_sent: sent, p_error: sent ? null : "Resend delivery failed." });
  return sent;
}

export async function cancelSubscriptionForCurrentUser(subscriptionId: string): Promise<CancelResult> {
  const actor = await resolveCancelActor();
  if (!actor) return { ok: false, status: 403, error: "Sign in to manage your subscription." };
  const service = createSupabaseAdminClient();
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!service || !secret) return { ok: false, status: 502, error: "Subscription management is not configured yet." };
  const paystack = createPaystackSubscriptionClient(secret);

  const deps: CancelDeps = {
    async loadSubscription(id) {
      const { data } = await service.from("donor_subscriptions")
        .select("id,status,provider_subscription_code,donor_id").eq("id", id).maybeSingle();
      if (!data) return null;
      const { data: donor } = await service.from("donors").select("email").eq("id", data.donor_id).maybeSingle();
      if (!donor) return null;
      return { id: data.id, code: data.provider_subscription_code, status: data.status, donorEmail: donor.email };
    },
    async fetchProviderSubscription(code) {
      try { return await paystack.fetchSubscription(code); } catch { return null; }
    },
    async disableProviderSubscription(code, token) {
      try { return await paystack.disableSubscription(code, token); } catch { return false; }
    },
    async finalize(id, actorId, actorKind) {
      const { data, error } = await service.rpc("finalize_subscription_cancellation", { p_subscription_id: id, p_actor_id: actorId, p_actor_kind: actorKind });
      const row = data?.[0];
      if (error || !row) return null;
      return { changed: row.changed, jobEnqueued: row.job_enqueued };
    },
  };

  const result = await cancelSubscription(deps, actor, subscriptionId);
  if (result.ok && result.emailQueued) {
    const { data: job } = await service.from("email_jobs").select("id")
      .eq("entity_type", "subscription").eq("entity_id", subscriptionId).eq("job_type", "subscription_cancellation").maybeSingle();
    if (job) await deliverCancellationJob(job.id).catch(() => false);
  }
  return result;
}
