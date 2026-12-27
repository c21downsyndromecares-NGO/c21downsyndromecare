import { createHash } from "node:crypto";
import { amountIsValid, channelsFor, effectiveChannel, isCurrency, toMinorUnits, type BankChannel, type DonationChannel, type DonationCurrency, type DonationFrequency } from "./donation-config";
import { classifyLedgerError, ledgerDonorMessages, logLedgerFailure } from "./ledger-readiness";
import { PaystackError, type PaystackClient, type PaystackTransaction } from "./paystack";

export type PlanRow = { id: string; provider_plan_code: string; amount_kobo: number; currency: string };
export type DonationRecord = {
  reference: string; amount_kobo: number; currency: string; status: string; frequency: string;
  channel: string | null; email: string; public_anonymous: boolean;
};
export type ConfirmInput = {
  reference: string; amountMinor: number; currency: string; email: string; payloadHash: string;
  channel: string | null; subscriptionCode: string | null; planCode: string | null;
};
export type SubscriptionEventInput = {
  payloadHash: string; eventType: string; subscriptionCode: string; email: string; planCode: string | null;
  status: "active" | "cancelled" | "non-renewing" | "attention"; nextPaymentAt: string | null; emailToken: string | null;
};

export type FlowDeps = {
  paystack: Pick<PaystackClient, "initialize" | "createPlan" | "verify">;
  findPlan(currency: string, amountMinor: number): Promise<PlanRow | null>;
  savePlan(plan: { name: string; currency: string; amountMinor: number; planCode: string }): Promise<PlanRow | null>;
  prepare(input: {
    reference: string; amountMinor: number; currency: string; email: string; fullName: string | null; anonymous: boolean;
    frequency: DonationFrequency; planId: string | null; channel: DonationChannel;
  }): Promise<void>;
  loadDonation(reference: string): Promise<DonationRecord | null>;
  // Resolves "rejected" when the database refuses a mismatching payment; throws on infrastructure errors.
  confirm(input: ConfirmInput): Promise<"confirmed" | "duplicate" | "rejected">;
  recordSubscriptionEvent(input: SubscriptionEventInput): Promise<void>;
  onConfirmed?(reference: string): Promise<void>;
  newReference(): string;
  callbackUrl: string;
  enabledCurrencies: readonly DonationCurrency[];
  enabledChannels?: readonly DonationChannel[];
  enabledBankChannels?: readonly BankChannel[];
  // Default false: `channels` is omitted so Paystack uses the merchant's active channels.
  restrictChannels?: boolean;
  // Only an explicit false blocks monthly gifts (the service passes PAYSTACK_RECURRING_ENABLED).
  recurringEnabled?: boolean;
};

export type StartInput = {
  amount: number; currency: string; frequency: DonationFrequency; channel: DonationChannel;
  email: string; fullName?: string | null; anonymous: boolean;
};
export type StartResult =
  | { ok: true; authorizationUrl: string; accessCode: string; reference: string; channels: string[] }
  | { ok: false; status: number; error: string };

export async function resolveMonthlyPlan(deps: Pick<FlowDeps, "paystack" | "findPlan" | "savePlan">, currency: string, amountMinor: number): Promise<PlanRow> {
  const cached = await deps.findPlan(currency, amountMinor);
  if (cached) return cached;
  const created = await deps.paystack.createPlan({
    name: `Chromosome 21 Down Syndrome Care Foundation Monthly Gift ${amountMinor / 100} ${currency}`, amount: amountMinor, interval: "monthly", currency,
  });
  // A concurrent request may have cached the same tier first; reuse whichever row won.
  const saved = await deps.savePlan({ name: `Chromosome 21 Down Syndrome Care Foundation Monthly Gift ${amountMinor / 100} ${currency}`, currency, amountMinor, planCode: created.plan_code });
  const plan = saved ?? await deps.findPlan(currency, amountMinor);
  if (!plan) throw new Error("Monthly plan could not be saved.");
  return plan;
}

export async function startDonation(input: StartInput, deps: FlowDeps): Promise<StartResult> {
  if (!isCurrency(input.currency) || !deps.enabledCurrencies.includes(input.currency)) return { ok: false, status: 400, error: "That currency is not enabled for donations." };
  if (!amountIsValid(input.currency, input.amount)) return { ok: false, status: 400, error: "Enter a whole donation amount within the allowed range for the selected currency." };
  const amountMinor = toMinorUnits(input.amount);
  const channel = effectiveChannel(input.frequency, input.channel, deps.restrictChannels ? deps.enabledChannels : ["card"], input.currency);
  const channels = channelsFor(input.frequency, input.channel, deps.enabledChannels, deps.enabledBankChannels, input.currency);
  let plan: PlanRow | null = null;
  if (input.frequency === "monthly") {
    try { plan = await resolveMonthlyPlan(deps, input.currency, amountMinor); }
    catch { return { ok: false, status: 502, error: "The monthly plan could not be prepared with Paystack. No payment was started." }; }
  }
  const reference = deps.newReference();
  try {
    await deps.prepare({
      reference, amountMinor, currency: input.currency, email: input.email, fullName: input.fullName?.trim() || null,
      anonymous: input.anonymous, frequency: input.frequency, planId: plan?.id ?? null, channel,
    });
  } catch (error) {
    const failure = classifyLedgerError(error);
    logLedgerFailure("prepare_donation_intent", failure);
    return { ok: false, status: 503, error: ledgerDonorMessages[failure.kind] };
  }
  // Card and monthly gifts use card-only checkout; Other payment options use Paystack's default multi-channel checkout.
  const otherPaymentOptions = input.frequency === "one-time" && input.channel === "other";
  const cardOnly = input.frequency === "monthly" || input.channel === "card";
  const attempt = (sent: string[]) => {
    const channelRestriction = cardOnly ? ["card"] : otherPaymentOptions ? null : sent;
    return deps.paystack.initialize({
      email: input.email,
      amount: amountMinor,
      currency: input.currency,
      reference,
      ...(channelRestriction ? { channels: channelRestriction } : {}),
      ...(plan ? { plan: plan.provider_plan_code } : {}),
      callback_url: deps.callbackUrl,
      metadata: { custom_fields: [{ display_name: "Public anonymity", variable_name: "anonymous", value: input.anonymous ? "yes" : "no" }] },
    });
  };
  const logFailure = (level: "warn" | "error", stage: string, error: unknown, sent: string[]) =>
    // Only Paystack's HTTP status and message are logged: never the secret key or donor details.
    console[level]("[donate:paystack]", JSON.stringify({ stage, status: error instanceof PaystackError ? error.status ?? null : null, message: error instanceof Error ? error.message.slice(0, 300) : "unknown", currency: input.currency, frequency: input.frequency, channels: sent }));
  let sent = channels;
  try {
    let initialized;
    try {
      initialized = await attempt(sent);
    } catch (error) {
      // Only an unactivated optional channel is retried, once, with card. Auth, amount and currency errors are never retried.
      if (!(deps.restrictChannels && isNoActiveChannel(error) && sent.some((channel) => channel !== "card"))) throw error;
      logFailure("warn", "initialize-channel-fallback", error, sent);
      sent = ["card"];
      initialized = await attempt(sent);
    }
    return { ok: true, authorizationUrl: initialized.authorization_url, accessCode: initialized.access_code, reference, channels: sent };
  } catch (error) {
    logFailure("error", "initialize", error, sent);
    if (input.currency === "USD" && isUsdUnsupported(error)) {
      return {
        ok: false,
        status: 400,
        error: "International USD payments are awaiting Paystack approval. For now, donate in NGN with your international card—your bank will convert the amount from your local currency—or retry USD after approval.",
      };
    }
    return { ok: false, status: 502, error: "Paystack could not start a secure checkout. Please try again later." };
  }
}

function isNoActiveChannel(error: unknown): boolean {
  return error instanceof PaystackError && error.status === 400 && /no active channel/i.test(error.message);
}

function isUsdUnsupported(error: unknown): boolean {
  return error instanceof PaystackError && /currency not supported by merchant/i.test(error.message);
}

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

function planCodeOf(transaction: PaystackTransaction): string | null {
  return transaction.plan?.plan_code ?? transaction.plan_object?.plan_code ?? null;
}

export type ConfirmOutcome =
  | { state: "confirmed" | "already_confirmed"; donation: DonationRecord }
  | { state: "pending" | "failed" | "mismatch" | "unknown" | "unavailable" };

// Shared by the callback page and the webhook: nothing is confirmed without a fresh
// server-to-server Paystack verification whose amount and currency match our ledger.
export async function verifyAndConfirm(reference: string, payloadHash: string, deps: FlowDeps, expectedEmail?: string): Promise<ConfirmOutcome> {
  let transaction: PaystackTransaction;
  try { transaction = await deps.paystack.verify(reference); } catch { return { state: "unavailable" }; }
  if (transaction.reference !== reference) { console.warn("[donate:reconcile]", JSON.stringify({ reference, why: "reference-mismatch" })); return { state: "mismatch" }; }
  if (transaction.status !== "success") return { state: ["failed", "abandoned", "reversed"].includes(transaction.status ?? "") ? "failed" : "pending" };
  const email = transaction.customer?.email;
  // When Paystack fees are passed to the donor, `amount` includes them and `requested_amount` is the gift we initialised.
  const paid = transaction.amount;
  const requested = typeof transaction.requested_amount === "number" && Number.isSafeInteger(transaction.requested_amount) && transaction.requested_amount > 0 ? transaction.requested_amount : paid;
  const currency = transaction.currency?.trim().toUpperCase();
  const existing = await deps.loadDonation(reference);
  const reject = (why: string): ConfirmOutcome => {
    // Reference, statuses, amounts and currency only: no donor details or secrets.
    console.warn("[donate:reconcile]", JSON.stringify({ reference, why, paystackStatus: transaction.status, paystackAmount: paid, requestedAmount: transaction.requested_amount ?? null, currency: currency ?? null, ledgerAmount: existing?.amount_kobo ?? null, ledgerCurrency: existing?.currency ?? null }));
    return { state: "mismatch" };
  };
  if (typeof paid !== "number" || !Number.isSafeInteger(paid) || typeof requested !== "number" || requested > paid || !currency) return reject("invalid-amount-or-currency");
  if (!email) return reject("missing-customer");
  if (expectedEmail && expectedEmail.toLowerCase() !== email.toLowerCase()) return reject("email-mismatch");

  if (existing && (existing.amount_kobo !== requested || existing.currency.toUpperCase() !== currency)) return reject("ledger-mismatch");
  if (!existing && !(transaction.subscription?.subscription_code ?? transaction.subscription_code) && !planCodeOf(transaction)) return { state: "unknown" };
  let result: "confirmed" | "duplicate" | "rejected";
  try {
    result = await deps.confirm({
      reference, amountMinor: requested, currency, email, payloadHash,
      channel: transaction.channel ?? null,
      subscriptionCode: transaction.subscription?.subscription_code ?? transaction.subscription_code ?? null,
      planCode: planCodeOf(transaction),
    });
  } catch { return { state: "unavailable" }; }
  if (result === "rejected") return reject("database-rejected");
  await deps.onConfirmed?.(reference).catch(() => undefined);
  const donation = await deps.loadDonation(reference);
  if (!donation) return { state: "unknown" };
  return { state: result === "confirmed" ? "confirmed" : "already_confirmed", donation };
}

export type WebhookResult = { status: number; body: Record<string, unknown> };
type WebhookEvent = {
  event?: string;
  data?: {
    reference?: string; status?: string; subscription_code?: string; email_token?: string; next_payment_date?: string;
    customer?: { email?: string }; plan?: { plan_code?: string };
    subscription?: { subscription_code?: string; email_token?: string; next_payment_date?: string };
  };
};

const subscriptionStatus: Record<string, SubscriptionEventInput["status"]> = {
  "subscription.create": "active", "subscription.disable": "cancelled", "subscription.not_renew": "non-renewing", "invoice.payment_failed": "attention",
};

// The caller has already verified the HMAC-SHA512 signature of rawBody.
export async function reconcileWebhook(rawBody: string, deps: FlowDeps): Promise<WebhookResult> {
  let event: WebhookEvent;
  try { event = JSON.parse(rawBody) as WebhookEvent; } catch { return { status: 400, body: { error: "Invalid JSON payload." } }; }
  const data = event.data;
  const name = event.event ?? "";
  const payloadHash = sha256(rawBody);

  if (name in subscriptionStatus) {
    const code = data?.subscription_code ?? data?.subscription?.subscription_code;
    const email = data?.customer?.email;
    if (!code || !email) return { status: 400, body: { error: "Incomplete subscription event." } };
    const next = data?.next_payment_date ?? data?.subscription?.next_payment_date;
    try {
      await deps.recordSubscriptionEvent({
        payloadHash, eventType: name, subscriptionCode: code, email, planCode: data?.plan?.plan_code ?? null,
        status: subscriptionStatus[name], nextPaymentAt: next && !Number.isNaN(Date.parse(next)) ? new Date(next).toISOString() : null,
        emailToken: data?.email_token ?? data?.subscription?.email_token ?? null,
      });
    } catch { return { status: 503, body: { error: "Subscription event could not be reconciled. Retry webhook delivery." } }; }
    return { status: 200, body: { received: true } };
  }

  if (name !== "charge.success") return { status: 200, body: { received: true, ignored: true } };
  if (!data?.reference || data.status !== "success") return { status: 400, body: { error: "Incomplete payment event." } };
  const outcome = await verifyAndConfirm(data.reference, payloadHash, deps, data.customer?.email);
  if (outcome.state === "confirmed" || outcome.state === "already_confirmed") return { status: 200, body: { received: true } };
  if (outcome.state === "unavailable") return { status: 502, body: { error: "Payment could not be reconciled." } };
  return { status: 400, body: { error: "Verified payment does not match a pending donation or active subscription." } };
}
