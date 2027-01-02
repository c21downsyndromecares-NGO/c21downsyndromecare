import "server-only";
import { randomUUID } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { parseEnabledBankChannels, parseEnabledChannels, parseSupportedCurrencies, recurringEnabled, recurringPlans, restrictChannels } from "@/lib/donation-config";
import { createPaystackClient } from "@/lib/paystack";
import { getSiteUrl } from "@/lib/site-url";
import { ledgerChannel } from "@/lib/ledger-readiness";
import { sendDonationReceipt } from "@/lib/email";
import type { FlowDeps } from "@/lib/donation-flow";
import type { RecurringOption } from "@/lib/donation-config";

export function getPaystackSecret(): string | null {
  return process.env.PAYSTACK_SECRET_KEY || null;
}

function configuredRecurringPlans() {
  const plans = recurringPlans(process.env);
  if (recurringEnabled(process.env) && process.env.PAYSTACK_RECURRING_PLANS?.trim() && plans.length === 0) {
    console.error("[donate:plans] Invalid recurring plan configuration; monthly giving is disabled.");
  }
  return plans;
}

export async function availableRecurringOptions(): Promise<RecurringOption[]> {
  const configured = configuredRecurringPlans();
  if (!configured.length) return [];
  const service = createSupabaseAdminClient();
  if (!service || !getPaystackSecret()) return [];
  const { data, error } = await service.from("donation_plans").select("currency,amount_kobo,interval,provider_plan_code")
    .eq("enabled", true).eq("interval", "monthly");
  if (error) {
    console.error("[donate:plans] Failed to load recurring plan availability.", error.code);
    return [];
  }
  return configured.filter((plan) => data.some((row) => row.currency === plan.currency && row.amount_kobo === plan.amountMinor && row.interval === plan.interval && row.provider_plan_code === plan.planCode))
    .map(({ currency, amountMinor, interval }) => ({ currency, amountMinor, interval }));
}

async function deliverReceipt(reference: string) {
  const service = createSupabaseAdminClient();
  if (!service || !process.env.RESEND_API_KEY) return;
  const { data: jobs, error } = await service.rpc("claim_donation_receipt", { p_reference: reference });
  const job = error ? undefined : jobs?.[0];
  if (!job?.job_id || !job.email) return;
  const { data: donation } = await service.from("donations").select("currency,donor_id").eq("reference", reference).maybeSingle();
  const { data: donor } = donation ? await service.from("donors").select("full_name").eq("id", donation.donor_id).maybeSingle() : { data: null };
  let sent = false;
  try { sent = await sendDonationReceipt(job.email, job.amount_kobo, reference, donor?.full_name, donation?.currency ?? "NGN"); } catch { sent = false; }
  // A failed send stays retryable; the donation itself is already committed.
  await service.from("email_jobs").update({
    status: sent ? "sent" : "failed", sent_at: sent ? new Date().toISOString() : null, last_error: sent ? null : "Resend delivery failed",
  }).eq("id", job.job_id);
}

export function createDonationFlowDeps(): FlowDeps | null {
  const secret = getPaystackSecret();
  const service = createSupabaseAdminClient();
  if (!secret || !service) return null;
  return {
    paystack: createPaystackClient(secret),
    enabledCurrencies: parseSupportedCurrencies(process.env.PAYSTACK_SUPPORTED_CURRENCIES),
    enabledChannels: parseEnabledChannels(process.env),
    enabledBankChannels: parseEnabledBankChannels(process.env),
    restrictChannels: restrictChannels(process.env),
    recurringPlans: configuredRecurringPlans(),
    callbackUrl: new URL("/donate/callback", getSiteUrl()).toString(),
    newReference: () => `c21_${randomUUID().replaceAll("-", "")}`,
    async findPlan(currency, amountMinor) {
      const { data, error } = await service.from("donation_plans").select("id,provider_plan_code,amount_kobo,currency")
        .eq("currency", currency).eq("amount_kobo", amountMinor).eq("interval", "monthly").eq("enabled", true).not("provider_plan_code", "is", null).maybeSingle();
      if (error) throw error;
      return data?.provider_plan_code ? { id: data.id, provider_plan_code: data.provider_plan_code, amount_kobo: data.amount_kobo, currency: data.currency } : null;
    },
    async prepare(input) {
      const { error } = await service.rpc("prepare_donation_intent", {
        p_reference: input.reference, p_amount_minor: input.amountMinor, p_currency: input.currency, p_email: input.email,
        p_full_name: input.fullName, p_is_anonymous: input.anonymous, p_frequency: input.frequency, p_plan_id: input.planId, p_channel: ledgerChannel(input.channel),
      });
      if (error) throw error;
    },
    async loadDonation(reference) {
      const { data } = await service.from("donations")
        .select("reference,amount_kobo,currency,status,frequency,channel,public_anonymous,donor_id").eq("reference", reference).maybeSingle();
      if (!data) return null;
      const { data: donor } = await service.from("donors").select("email").eq("id", data.donor_id).maybeSingle();
      return { reference: data.reference, amount_kobo: data.amount_kobo, currency: data.currency, status: data.status, frequency: data.frequency, channel: data.channel, public_anonymous: data.public_anonymous, email: donor?.email ?? "" };
    },
    async confirm(input) {
      const { data, error } = await service.rpc("confirm_donation", {
        p_reference: input.reference, p_amount_minor: input.amountMinor, p_currency: input.currency, p_email: input.email,
        p_payload_hash: input.payloadHash, p_channel: input.channel, p_subscription_code: input.subscriptionCode, p_provider_plan_code: input.planCode,
      });
      if (error?.code === "P0001") return "rejected";
      if (error) throw error;
      return data === "confirmed" ? "confirmed" : "duplicate";
    },
    async recordSubscriptionEvent(input) {
      const { error } = await service.rpc("record_subscription_event", {
        p_payload_hash: input.payloadHash, p_event_type: input.eventType, p_subscription_code: input.subscriptionCode, p_email: input.email,
        p_provider_plan_code: input.planCode, p_status: input.status, p_next_payment_at: input.nextPaymentAt, p_email_token: input.emailToken,
      });
      if (error) throw error;
    },
    onConfirmed: deliverReceipt,
  };
}

// Finds the Paystack subscription code behind a monthly donation reference.
export async function findSubscriptionCodeForReference(reference: string): Promise<string | null> {
  const service = createSupabaseAdminClient();
  if (!service) return null;
  const { data: donation } = await service.from("donations").select("donor_id,plan_id,subscription_id,frequency").eq("reference", reference).maybeSingle();
  if (!donation || donation.frequency !== "monthly") return null;
  const query = service.from("donor_subscriptions").select("provider_subscription_code");
  const { data } = donation.subscription_id
    ? await query.eq("id", donation.subscription_id).maybeSingle()
    : await query.eq("donor_id", donation.donor_id).eq("plan_id", donation.plan_id ?? "").order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data?.provider_subscription_code ?? null;
}
