import { createHash } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { verifyPaystackSignature } from "@/lib/security";
import { sendDonationReceipt } from "@/lib/email";

export const runtime = "nodejs";

type PaystackEvent = {
  event?: string;
  data?: {
    reference?: string;
    amount?: number;
    currency?: string;
    status?: string;
    customer?: { email?: string };
    subscription_code?: string;
    subscription?: { subscription_code?: string };
    plan?: { plan_code?: string };
    next_payment_date?: string;
    metadata?: { custom_fields?: Array<{ variable_name?: string; value?: string }> };
  };
};

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (rawBody.length > 1_000_000) return Response.json({ error: "Payload too large." }, { status: 413 });
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret || !verifyPaystackSignature(rawBody, request.headers.get("x-paystack-signature"), secret)) {
    return Response.json({ error: "Invalid Paystack signature." }, { status: 401 });
  }
  let event: PaystackEvent;
  try { event = JSON.parse(rawBody) as PaystackEvent; } catch { return Response.json({ error: "Invalid JSON payload." }, { status: 400 }); }
  const supabase = createSupabaseAdminClient();
  if (!supabase) return Response.json({ error: "Donation ledger is unavailable." }, { status: 503 });
  const payloadHash = createHash("sha256").update(rawBody).digest("hex");

  if (["subscription.create", "subscription.disable", "subscription.not_renew"].includes(event.event ?? "")) {
    const subscription = event.data;
    const subscriptionCode = subscription?.subscription_code;
    const email = subscription?.customer?.email;
    const planCode = subscription?.plan?.plan_code;
    if (!subscriptionCode || !email || !planCode) return Response.json({ error: "Incomplete subscription event." }, { status: 400 });
    const status = event.event === "subscription.create" ? "active" : event.event === "subscription.disable" ? "cancelled" : "non-renewing";
    const nextPaymentAt = subscription?.next_payment_date && !Number.isNaN(Date.parse(subscription.next_payment_date))
      ? new Date(subscription.next_payment_date).toISOString()
      : null;
    const anonymous = subscription?.metadata?.custom_fields?.some((field) => field.variable_name === "anonymous" && field.value === "yes") ?? false;
    const { error } = await supabase.rpc("record_subscription_event", {
      p_payload_hash: payloadHash,
      p_event_type: event.event!,
      p_subscription_code: subscriptionCode,
      p_email: email,
      p_provider_plan_code: planCode,
      p_status: status,
      p_next_payment_at: nextPaymentAt,
      p_is_anonymous: anonymous,
    });
    if (error) return Response.json({ error: "Subscription event could not be reconciled. Retry webhook delivery." }, { status: 503 });
    return Response.json({ received: true }, { status: 200 });
  }

  const payment = event.data;
  if (event.event !== "charge.success" || !payment?.reference || typeof payment.amount !== "number" || !Number.isSafeInteger(payment.amount) || payment.status !== "success" || payment.currency !== "NGN" || !payment.customer?.email) {
    return Response.json({ error: "Unsupported or incomplete payment event." }, { status: 400 });
  }

  const verification = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(payment.reference)}`, {
    headers: { Authorization: `Bearer ${secret}` },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!verification.ok) return Response.json({ error: "Payment could not be reconciled." }, { status: 502 });
  const verified = await verification.json();
  const transaction = verified?.data;
  if (verified?.status !== true || transaction?.status !== "success" || transaction?.reference !== payment.reference || transaction?.amount !== payment.amount || transaction?.currency !== "NGN" || transaction?.customer?.email?.toLowerCase() !== payment.customer.email.toLowerCase()) {
    return Response.json({ error: "Verified payment does not match the signed event." }, { status: 400 });
  }

  const anonymous = payment.metadata?.custom_fields?.some((field) => field.variable_name === "anonymous" && field.value === "yes") ?? false;
  const { data: pendingDonation, error: lookupError } = await supabase.from("donations")
    .select("reference").eq("reference", payment.reference).maybeSingle();
  if (lookupError) return Response.json({ error: "Donation reference could not be reconciled." }, { status: 503 });
  const recurringSubscriptionCode = payment.subscription_code ?? payment.subscription?.subscription_code;
  const { error } = pendingDonation
    ? await supabase.rpc("record_verified_donation", {
      p_reference: payment.reference,
      p_amount_kobo: payment.amount,
      p_email: payment.customer.email,
      p_payload_hash: payloadHash,
      p_is_anonymous: anonymous,
    })
    : recurringSubscriptionCode
      ? await supabase.rpc("record_subscription_payment", {
        p_reference: payment.reference,
        p_amount_kobo: payment.amount,
        p_email: payment.customer.email,
        p_payload_hash: payloadHash,
        p_subscription_code: recurringSubscriptionCode,
      })
      : { error: new Error("No pending one-time donation or active subscription matched the reference.") };
  if (error) return Response.json({ error: "Payment was verified but could not be recorded. Retry webhook delivery." }, { status: 503 });
  if (process.env.RESEND_API_KEY && process.env.C21_RECEIPT_FROM) {
    const { data: jobs, error: claimError } = await supabase.rpc("claim_donation_receipt", { p_reference: payment.reference });
    if (claimError) return Response.json({ error: "Payment is recorded, but receipt delivery could not be started." }, { status: 503 });
    const job = Array.isArray(jobs) ? jobs[0] as { job_id?: string; email?: string; amount_kobo?: number } | undefined : undefined;
    if (job?.job_id && job.email && typeof job.amount_kobo === "number") {
      let sent = false;
      try { sent = await sendDonationReceipt(job.email, job.amount_kobo, payment.reference); } catch { sent = false; }
      // Persist a retryable failure; the Paystack event is already committed to the ledger.
      const { error: updateError } = await supabase.from("email_jobs").update({
        status: sent ? "sent" : "failed",
        sent_at: sent ? new Date().toISOString() : null,
        last_error: sent ? null : "Resend delivery failed",
      }).eq("id", job.job_id);
      if (updateError) return Response.json({ error: "Payment is recorded, but receipt status could not be saved." }, { status: 503 });
    }
  }
  return Response.json({ received: true }, { status: 200 });
}
