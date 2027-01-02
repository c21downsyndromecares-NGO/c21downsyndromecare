import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { channelsFor, recurringEnabled, recurringPlans, restrictChannels, anyCountryCopy, currencySymbol, formatMoney, parseEnabledBankChannels, parseEnabledChannels, internationalCardCopy, monthlyWalletNote, parseSupportedCurrencies } from "../app/lib/donation-config";
import { donationInitializeSchema } from "../app/lib/donation-validation";
import { reconcileWebhook, sha256, startDonation, verifyAndConfirm, type ConfirmInput, type DonationRecord, type FlowDeps, type PlanRow, type SubscriptionEventInput } from "../app/lib/donation-flow";
import { createManageToken, readManageToken } from "../app/lib/manage-token";
import { verifyPaystackSignature } from "../app/lib/security";
import { PaystackError } from "../app/lib/paystack";

const reference = `c21_${"a".repeat(32)}`;

function harness(options: { transaction?: Record<string, unknown>; currencies?: FlowDeps["enabledCurrencies"] } = {}) {
  const calls = { initialize: [] as Record<string, unknown>[], prepared: [] as Record<string, unknown>[], confirmed: [] as ConfirmInput[], subscriptions: [] as SubscriptionEventInput[] };
  const plans = new Map<string, PlanRow>([["NGN:500000", { id: "plan-1", provider_plan_code: "PLN_1", amount_kobo: 500_000, currency: "NGN" }]]);
  const donations = new Map<string, DonationRecord>();
  const seenHashes = new Set<string>();
  const deps: FlowDeps = {
    enabledCurrencies: options.currencies ?? ["NGN", "USD"],
    recurringPlans: [{ currency: "NGN", interval: "monthly", amountMinor: 500_000, planCode: "PLN_1" }],
    callbackUrl: "https://example.org/donate/callback",
    newReference: () => reference,
    paystack: {
      initialize: async (payload) => { calls.initialize.push(payload); return { authorization_url: "https://checkout.paystack.com/x", access_code: "x", reference: String(payload.reference) }; },
      verify: async () => options.transaction ?? { status: "success", reference, amount: 500_000, currency: "NGN", channel: "card", customer: { email: "donor@example.org" } },
    },
    findPlan: async (currency, amount) => plans.get(`${currency}:${amount}`) ?? null,
    prepare: async (input) => {
      calls.prepared.push(input);
      donations.set(input.reference, { reference: input.reference, amount_kobo: input.amountMinor, currency: input.currency, status: "pending", frequency: input.frequency, channel: input.channel, email: input.email, public_anonymous: input.anonymous });
    },
    loadDonation: async (ref) => donations.get(ref) ?? null,
    confirm: async (input) => {
      calls.confirmed.push(input);
      if (seenHashes.has(input.payloadHash)) return "duplicate";
      seenHashes.add(input.payloadHash);
      const donation = donations.get(input.reference);
      if (!donation) return "rejected";
      if (donation.status === "verified") return "duplicate";
      donations.set(input.reference, { ...donation, status: "verified", channel: input.channel });
      return "confirmed";
    },
    recordSubscriptionEvent: async (input) => { calls.subscriptions.push(input); },
  };
  return { deps, calls, plans, donations };
}

const base = { amount: 5000, currency: "NGN", frequency: "one-time" as const, channel: "card" as const, email: "donor@example.org", anonymous: true };

test("currency list defaults to NGN and USD and ignores unsupported codes", () => {
  assert.deepEqual(parseSupportedCurrencies(undefined), ["NGN", "USD"]);
  assert.deepEqual(parseSupportedCurrencies("usd, ghs ,XXX,USD"), ["USD", "GHS"]);
  assert.deepEqual(parseSupportedCurrencies("XXX"), ["NGN", "USD"]);
});

test("wallet flags do not add donor-facing wallet options", () => {
  assert.deepEqual(parseEnabledChannels({}), ["card"]);
  // Wallet options are not part of the donor-facing channel list; only card and "other" exist.
  assert.deepEqual(parseEnabledChannels({ PAYSTACK_ENABLED_CHANNELS: "apple_pay,bogus" }), ["card"]);
  assert.deepEqual(parseEnabledChannels({ PAYSTACK_ENABLED_CHANNELS: "card, Google_Pay", PAYSTACK_ENABLE_APPLE_PAY: "true" }), ["card"]);
  assert.deepEqual(parseEnabledChannels({ PAYSTACK_ENABLE_GOOGLE_PAY: "0" }), ["card"]);
});

test("wallet preferences always resolve to the card channel", () => {
  const all = ["card", "apple_pay", "google_pay"] as const;
  assert.deepEqual(channelsFor("one-time", "apple_pay"), ["card"]);
  assert.deepEqual(channelsFor("one-time", "apple_pay", all), ["card"]);
  assert.deepEqual(channelsFor("one-time", "card", ["card", "google_pay"]), ["card"]);
  assert.deepEqual(channelsFor("monthly", "google_pay", all), ["card"]);
  assert.match(internationalCardCopy, /any international Visa, Mastercard or Verve card/);
  assert.match(internationalCardCopy, /exchange rate/);
  assert.match(monthlyWalletNote, /one-time/);
});

test("initialization records a pending donation then starts Paystack with card-only channels", async () => {
  const { deps: plain, calls } = harness();
  const deps = { ...plain, restrictChannels: true, enabledChannels: ["card", "apple_pay", "google_pay"] as const };
  const result = await startDonation({ ...base, channel: "apple_pay" }, deps);
  assert.equal(result.ok, true);
  assert.equal(calls.prepared.length, 1);
  assert.equal(calls.prepared[0].amountMinor, 500_000);
  assert.equal(calls.prepared[0].channel, "apple_pay");
  assert.deepEqual(calls.initialize[0].channels, ["card"]);
  assert.equal(calls.initialize[0].amount, 500_000);
  assert.equal(calls.initialize[0].currency, "NGN");
  assert.equal("plan" in calls.initialize[0], false);
});

test("monthly gifts use the exact allowlisted plan and record monthly metadata", async () => {
  const { deps: plain, calls } = harness();
  const deps = { ...plain, restrictChannels: true };
  const first = await startDonation({ ...base, frequency: "monthly" }, deps);
  const second = await startDonation({ ...base, frequency: "monthly" }, deps);
  assert.equal(first.ok && second.ok, true);
  assert.equal(calls.initialize[0].plan, "PLN_1");
  assert.equal(calls.initialize[1].plan, "PLN_1");
  assert.deepEqual(calls.initialize[0].channels, ["card"]);
  assert.equal(calls.prepared[0].channel, "card");
  assert.equal(calls.prepared[0].frequency, "monthly");
  assert.equal(calls.prepared[0].planId, "plan-1");
});

test("unmapped or mismatched monthly requests fail before ledger or Paystack", async () => {
  const { deps, calls, plans } = harness();
  for (const input of [{ ...base, frequency: "monthly" as const, currency: "USD", amount: 10 }, { ...base, frequency: "monthly" as const, amount: 6000 }, { ...base, frequency: "monthly" as const, channel: "other" as const }]) {
    const result = await startDonation(input, deps);
    assert.equal(!result.ok && result.status, 400);
    assert.equal(!result.ok && result.code, "recurring_unavailable");
  }
  plans.set("NGN:500000", { id: "bad", provider_plan_code: "PLN_OTHER", amount_kobo: 500_000, currency: "NGN" });
  assert.equal((await startDonation({ ...base, frequency: "monthly" }, deps)).ok, false);
  assert.equal(calls.prepared.length + calls.initialize.length, 0);
});

test("initialization rejects disabled currencies and out-of-range amounts without calling Paystack", async () => {
  const { deps, calls } = harness({ currencies: ["NGN"] });
  assert.equal((await startDonation({ ...base, currency: "USD" }, deps)).ok, false);
  assert.equal((await startDonation({ ...base, amount: 50 }, deps)).ok, false);
  assert.equal((await startDonation({ ...base, amount: 100_000_001 }, deps)).ok, false);
  assert.equal(calls.prepared.length + calls.initialize.length, 0);
});

test("callback verification confirms a matching payment and is idempotent", async () => {
  const { deps } = harness();
  await startDonation(base, deps);
  const first = await verifyAndConfirm(reference, sha256(`callback:${reference}`), deps);
  assert.equal(first.state, "confirmed");
  const second = await verifyAndConfirm(reference, sha256(`callback:${reference}`), deps);
  assert.equal(second.state, "already_confirmed");
});

test("callback verification rejects amount, currency and unsuccessful status mismatches", async () => {
  for (const [override, expected] of [
    [{ amount: 100 }, "mismatch"], [{ currency: "USD" }, "mismatch"], [{ status: "failed" }, "failed"], [{ status: "ongoing" }, "pending"], [{ reference: "c21_other" }, "mismatch"],
  ] as const) {
    const { deps, donations } = harness({ transaction: { ...{ status: "success", reference, amount: 500_000, currency: "NGN", customer: { email: "donor@example.org" } }, ...override } });
    await startDonation(base, deps);
    const outcome = await verifyAndConfirm(reference, sha256("callback"), deps);
    assert.equal(outcome.state, expected);
    assert.equal(donations.get(reference)?.status, "pending");
  }
});

const successTx = { status: "success", reference, amount: 500_000, currency: "NGN", customer: { email: "donor@example.org" } };

test("pass-the-fees: a charged amount above the requested gift reconciles to the ledger gift", async () => {
  const { deps, calls, donations } = harness({ transaction: { ...successTx, amount: 507_700, requested_amount: 500_000, fees: 7_700, currency: "ngn" } });
  await startDonation(base, deps);
  const outcome = await verifyAndConfirm(reference, sha256("callback"), deps);
  assert.equal(outcome.state, "confirmed");
  assert.equal(calls.confirmed[0].amountMinor, 500_000);
  assert.equal(calls.confirmed[0].currency, "NGN");
  assert.equal(donations.get(reference)?.status, "verified");
});

test("fee-inclusive amounts without requested_amount, understated or foreign requested amounts are rejected and logged without PII", async () => {
  for (const tx of [{ ...successTx, amount: 507_700 }, { ...successTx, amount: 507_700, requested_amount: 507_700 }, { ...successTx, amount: 400_000, requested_amount: 500_000 }, { ...successTx, requested_amount: 500_000, currency: "USD" }]) {
    const { deps, donations } = harness({ transaction: tx });
    await startDonation(base, deps);
    const capture = captureConsole();
    let outcome;
    try { outcome = await verifyAndConfirm(reference, sha256("callback"), deps); } finally { capture.restore(); }
    assert.equal(outcome.state, "mismatch");
    assert.equal(donations.get(reference)?.status, "pending");
    const line = capture.lines.find((entry) => entry.level === "warn")?.text ?? "";
    assert.match(line, /^\[donate:reconcile\]/);
    assert.match(line, new RegExp(reference));
    assert.match(line, /"ledgerAmount":500000/);
    assert.doesNotMatch(line, /donor@example\.org|sk_/);
  }
});

test("webhook charge.success reconciles a pass-the-fees payment through the same verification", async () => {
  const { deps, donations } = harness({ transaction: { ...successTx, amount: 507_700, requested_amount: 500_000 } });
  await startDonation(base, deps);
  const body = JSON.stringify({ event: "charge.success", data: { reference, status: "success", customer: { email: "donor@example.org" } } });
  assert.equal((await reconcileWebhook(body, deps)).status, 200);
  assert.equal(donations.get(reference)?.status, "verified");
});

test("webhook signatures use HMAC-SHA512 of the raw body", () => {
  const body = JSON.stringify({ event: "charge.success" });
  const signature = createHmac("sha512", "sk_test").update(body).digest("hex");
  assert.equal(verifyPaystackSignature(body, signature, "sk_test"), true);
  assert.equal(verifyPaystackSignature(body, signature, "other"), false);
  assert.equal(verifyPaystackSignature(`${body} `, signature, "sk_test"), false);
  assert.equal(verifyPaystackSignature(body, null, "sk_test"), false);
});

test("charge.success webhooks confirm once and replays are harmless", async () => {
  const { deps, calls } = harness();
  await startDonation(base, deps);
  const body = JSON.stringify({ event: "charge.success", data: { reference, status: "success", customer: { email: "donor@example.org" } } });
  assert.equal((await reconcileWebhook(body, deps)).status, 200);
  assert.equal((await reconcileWebhook(body, deps)).status, 200);
  assert.deepEqual(calls.confirmed.map((item) => item.payloadHash), [sha256(body), sha256(body)]);
  assert.equal(calls.confirmed[0].channel, "card");
});

test("monthly webhook verification preserves the plan and remains idempotent", async () => {
  const { deps, calls, donations } = harness({ transaction: { status: "success", reference, amount: 500_000, currency: "NGN", channel: "card", customer: { email: "donor@example.org" }, plan: { plan_code: "PLN_1" }, subscription: { subscription_code: "SUB_1" } } });
  await startDonation({ ...base, frequency: "monthly" }, deps);
  const body = JSON.stringify({ event: "charge.success", data: { reference, status: "success", customer: { email: "donor@example.org" } } });
  assert.equal((await reconcileWebhook(body, deps)).status, 200);
  assert.equal((await reconcileWebhook(body, deps)).status, 200);
  assert.equal(donations.get(reference)?.frequency, "monthly");
  assert.equal(calls.confirmed[0].planCode, "PLN_1");
  assert.equal(calls.confirmed[0].subscriptionCode, "SUB_1");
});

test("renewal charges without a pending row are passed to the database with the plan and subscription", async () => {
  const renewal = `c21_${"b".repeat(32)}`;
  const { deps, calls } = harness({ transaction: { status: "success", reference: renewal, amount: 500_000, currency: "NGN", customer: { email: "donor@example.org" }, plan: { plan_code: "PLN_1" } } });
  const result = await reconcileWebhook(JSON.stringify({ event: "charge.success", data: { reference: renewal, status: "success", customer: { email: "donor@example.org" } } }), deps);
  assert.equal(result.status, 400); // the fake ledger knows no subscription, mirroring a rejected renewal
  assert.equal(calls.confirmed[0].planCode, "PLN_1");
  assert.equal(calls.confirmed[0].reference, renewal);
});

test("subscription events map to statuses and carry the email token", async () => {
  const { deps, calls } = harness();
  const customer = { email: "donor@example.org" };
  const send = (event: string, data: Record<string, unknown>) => reconcileWebhook(JSON.stringify({ event, data }), deps);
  await send("subscription.create", { subscription_code: "SUB_1", email_token: "tok", next_payment_date: "2027-01-23T00:00:00.000Z", customer, plan: { plan_code: "PLN_1" } });
  await send("invoice.payment_failed", { subscription: { subscription_code: "SUB_1" }, customer });
  await send("subscription.not_renew", { subscription_code: "SUB_1", customer, plan: { plan_code: "PLN_1" } });
  await send("subscription.disable", { subscription_code: "SUB_1", customer, plan: { plan_code: "PLN_1" } });
  assert.deepEqual(calls.subscriptions.map((item) => item.status), ["active", "attention", "non-renewing", "cancelled"]);
  assert.equal(calls.subscriptions[0].emailToken, "tok");
  assert.equal(calls.subscriptions[0].nextPaymentAt, "2027-01-23T00:00:00.000Z");
  assert.equal((await send("customeridentification.success", {})).status, 200);
  assert.equal((await send("subscription.create", { customer })).status, 400);
});

test("manage tokens are signed, scoped to a reference and expire", () => {
  const token = createManageToken(reference, "sk_test", 1_000);
  assert.equal(readManageToken(token, "sk_test", 2_000), reference);
  assert.equal(readManageToken(token, "other", 2_000), null);
  assert.equal(readManageToken(token.replace("a", "b"), "sk_test", 2_000), null);
  assert.equal(readManageToken(token, "sk_test", 1_000 + 91 * 24 * 60 * 60 * 1000), null);
  assert.equal(readManageToken("garbage", "sk_test"), null);
});

test("wallet and monthly gift checkouts use card-only channels", async () => {
  const { deps, calls } = harness();
  const open = { ...deps, enabledChannels: ["card", "apple_pay", "google_pay", "bank"] as const, enabledBankChannels: ["ussd"] as const };
  await startDonation({ ...base, channel: "apple_pay" }, open);
  await startDonation({ ...base, frequency: "monthly" }, open);
  for (const payload of calls.initialize) assert.deepEqual(payload.channels, ["card"]);
  assert.equal(calls.prepared[0].channel, "apple_pay");
  assert.equal(calls.prepared[1].channel, "card");
  await startDonation({ ...base, channel: "apple_pay" }, { ...open, restrictChannels: true });
  assert.deepEqual(calls.initialize[2].channels, ["card"]);
});

test("monthly gifts fail closed when no recurring plan is enabled", async () => {
  const { deps, calls } = harness();
  const monthly = await startDonation({ ...base, frequency: "monthly" }, { ...deps, recurringPlans: [] });
  assert.equal(!monthly.ok && monthly.status, 400);
  assert.equal(calls.prepared.length, 0);
  assert.equal((await startDonation(base, { ...deps, recurringPlans: [] })).ok, true);
});

test("recurring request flags cannot be ignored or conflict with frequency and interval", () => {
  const body = { ...base, turnstileToken: "token" };
  const recurring = donationInitializeSchema.safeParse({ ...body, frequency: undefined, recurring: true, interval: "monthly" });
  assert.equal(recurring.success && recurring.data.frequency, "monthly");
  for (const input of [{ ...body, recurring: false }, { ...body, frequency: undefined }]) {
    const parsed = donationInitializeSchema.safeParse(input);
    assert.equal(parsed.success && parsed.data.frequency, "one-time");
  }
  for (const input of [{ ...body, recurring: true }, { ...body, frequency: "monthly", recurring: false }, { ...body, interval: "weekly" }, { ...body, plan: "PLN_unknown" }]) {
    assert.equal(donationInitializeSchema.safeParse(input).success, false);
  }
});

test("validated recurring flags reach the mapped monthly flow; omitted and false remain one-time", async () => {
  for (const flag of [true, false, undefined]) {
    const { deps, calls } = harness();
    const parsed = donationInitializeSchema.parse({ ...base, frequency: undefined, recurring: flag, turnstileToken: "token" });
    const result = await startDonation(parsed, deps);
    assert.equal(result.ok, true);
    assert.equal(calls.prepared[0].frequency, flag ? "monthly" : "one-time");
    assert.equal(calls.initialize[0].plan, flag ? "PLN_1" : undefined);
  }
  const { deps, calls } = harness();
  const parsed = donationInitializeSchema.parse({ ...base, currency: "USD", amount: 10, frequency: undefined, recurring: true, turnstileToken: "token" });
  const result = await startDonation(parsed, deps);
  assert.equal(!result.ok && result.status, 400);
  assert.equal(calls.initialize.length, 0);
});

test("recurring configuration rejects malformed and ambiguous entries", () => {
  const env = { PAYSTACK_RECURRING_ENABLED: "true", PAYSTACK_RECURRING_PLANS: "NGN:monthly:500000:PLN_1" };
  assert.equal(recurringPlans(env).length, 1);
  assert.deepEqual(recurringPlans({ ...env, PAYSTACK_RECURRING_ENABLED: "false" }), []);
  for (const raw of ["NGN:weekly:500000:PLN_1", "USD:monthly:500001:PLN_1", "NGN:monthly:500000:PLN_1,NGN:monthly:500000:PLN_2", "NGN:monthly:500000:PLN_1,USD:monthly:1000:PLN_1"]) {
    assert.deepEqual(recurringPlans({ ...env, PAYSTACK_RECURRING_PLANS: raw }), []);
  }
});

test("default configuration never sends wallet channels to Paystack", async () => {
  const { deps, calls } = harness();
  assert.equal((await startDonation({ ...base, channel: "google_pay" }, deps)).ok, true);
  assert.deepEqual(calls.initialize[0].channels, ["card"]);
  assert.equal(calls.prepared[0].channel, "google_pay");
});

test("Paystack initialization failures are logged as [donate:paystack] without secrets or donor details", async () => {
  const { deps } = harness();
  const failing = { ...deps, paystack: { ...deps.paystack, initialize: async () => { throw new PaystackError("Channel apple_pay is not enabled", 400); } } };
  const logged: string[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => { logged.push(args.map(String).join(" ")); };
  let result;
  try { result = await startDonation(base, failing); } finally { console.error = original; }
  assert.equal(result.ok, false);
  assert.equal(!result.ok && result.error, "Paystack could not start a secure checkout. Please try again later.");
  const line = logged.find((entry) => entry.startsWith("[donate:paystack]")) ?? "";
  assert.match(line, /"status":400/);
  assert.match(line, /Channel apple_pay is not enabled/);
  assert.doesNotMatch(line, /donor@example\.org|sk_|Bearer/);
});

test("bank options are grouped under the 'other' option: one-time naira gifts only, and Paystack picks the channel", async () => {
  const env = { PAYSTACK_ENABLED_CHANNELS: "ussd,bank_transfer,bogus" };
  assert.deepEqual(parseEnabledBankChannels(env), ["bank_transfer", "ussd"]);
  assert.deepEqual(parseEnabledChannels(env), ["card"]);
  const bank = parseEnabledBankChannels(env);
  const enabled = ["card", "other"] as const;
  assert.deepEqual(channelsFor("one-time", "other", enabled, bank, "NGN"), ["bank_transfer", "ussd"]);
  assert.deepEqual(channelsFor("one-time", "other", enabled, bank, "USD"), ["card"]);
  assert.deepEqual(channelsFor("monthly", "other", enabled, bank, "NGN"), ["card"]);
  assert.deepEqual(channelsFor("one-time", "other", ["card"], [], "NGN"), ["card"]);

  const { deps, calls } = harness();
  assert.equal((await startDonation({ ...base, channel: "other" }, { ...deps, enabledChannels: enabled, enabledBankChannels: bank })).ok, true);
  assert.equal("channels" in calls.initialize[0], false);
  assert.equal(calls.prepared[0].channel, "other");
  assert.equal((await startDonation({ ...base, channel: "other", currency: "USD", amount: 10 }, deps)).ok, true);
  assert.equal(calls.prepared[1].channel, "card");
  assert.equal("channels" in calls.initialize[1], false);
});

test("currencies use symbols, no FX is applied, and the any-country sentence is concise", () => {
  assert.deepEqual(["NGN", "USD"].map(currencySymbol), ["₦", "$"]);
  assert.equal(formatMoney(500_000, "NGN"), "₦5,000");
  assert.equal(formatMoney(1_050, "USD"), "$10.50");
  assert.equal(anyCountryCopy, "Donations from outside Nigeria are processed in USD. Your financial institution converts the charge from your local currency to USD.");
});

function captureConsole() {
  const lines: { level: string; text: string }[] = [];
  const original = { warn: console.warn, error: console.error };
  console.warn = (...args: unknown[]) => { lines.push({ level: "warn", text: args.map(String).join(" ") }); };
  console.error = (...args: unknown[]) => { lines.push({ level: "error", text: args.map(String).join(" ") }); };
  return { lines, restore: () => { console.warn = original.warn; console.error = original.error; } };
}

test("PAYSTACK_ENABLED_CHANNELS is normalised: whitespace, casing, duplicates, empty and unset", () => {
  assert.deepEqual(parseEnabledChannels({}), ["card"]);
  assert.deepEqual(parseEnabledChannels({ PAYSTACK_ENABLED_CHANNELS: "" }), ["card"]);
  assert.deepEqual(parseEnabledChannels({ PAYSTACK_ENABLED_CHANNELS: " , ;  " }), ["card"]);
  assert.deepEqual(parseEnabledChannels({ PAYSTACK_ENABLED_CHANNELS: " Card , APPLE_PAY,apple_pay ,\tUSSD\n" }), ["card"]);
  assert.deepEqual(parseEnabledBankChannels({ PAYSTACK_ENABLED_CHANNELS: "USSD, ussd , Bank_Transfer ,ussd" }), ["bank_transfer", "ussd"]);
});

test("'No active channel' on the 'other' option retries once but leaves both attempts unrestricted", async () => {
  const { deps, calls } = harness();
  let attempts = 0;
  const sentChannels: unknown[] = [];
  const paystack = { ...deps.paystack, initialize: async (payload: Record<string, unknown>) => {
    attempts += 1;
    sentChannels.push(payload.channels);
    if (attempts === 1) throw new PaystackError("No active channel to process transaction. Please contact merchant", 400);
    return deps.paystack.initialize(payload);
  } };
  const capture = captureConsole();
  let result;
  try { result = await startDonation({ ...base, channel: "other" }, { ...deps, restrictChannels: true, paystack, enabledChannels: ["card", "other"], enabledBankChannels: ["bank_transfer", "ussd"] }); } finally { capture.restore(); }
  assert.equal(result.ok, true);
  assert.equal(attempts, 2);
  assert.deepEqual(sentChannels, [undefined, undefined]);
  assert.deepEqual(result.ok && result.channels, ["card"]);
  assert.equal(calls.prepared.length, 1);
  assert.equal(calls.initialize.some((payload) => "channels" in payload), false);
  const warning = capture.lines.find((line) => line.level === "warn");
  assert.match(warning?.text ?? "", /^\[donate:paystack\]/);
  assert.match(warning?.text ?? "", /"channels":\["bank_transfer","ussd"\]/);
  assert.match(warning?.text ?? "", /"status":400/);
  assert.equal(capture.lines.some((line) => line.level === "error"), false);
});

test("card and wallet 'No active channel' errors and other 400s are not retried and log the channels", async () => {
  for (const [message, channel] of [["No active channel to process transaction. Please contact merchant", "card"], ["Invalid amount", "apple_pay"], ["Invalid key", "apple_pay"]] as const) {
    const { deps } = harness();
    let attempts = 0;
    const paystack = { ...deps.paystack, initialize: async () => { attempts += 1; throw new PaystackError(message, message === "Invalid key" ? 401 : 400); } };
    const capture = captureConsole();
    let result;
    try { result = await startDonation({ ...base, channel }, { ...deps, paystack, restrictChannels: true }); } finally { capture.restore(); }
    assert.equal(result.ok, false);
    assert.equal(attempts, 1);
    const line = capture.lines.find((entry) => entry.level === "error")?.text ?? "";
    assert.match(line, /"channels":\["card"\]/);
    assert.match(line, new RegExp(message));
  }
});

test("unrestricted requests never retry 'No active channel' and surface the safe error", async () => {
  const { deps } = harness();
  let attempts = 0;
  const paystack = { ...deps.paystack, initialize: async () => { attempts += 1; throw new PaystackError("No active channel to process transaction. Please contact merchant", 400); } };
  const capture = captureConsole();
  let result;
  try { result = await startDonation(base, { ...deps, paystack }); } finally { capture.restore(); }
  assert.equal(attempts, 1);
  assert.equal(!result.ok && result.error, "Paystack could not start a secure checkout. Please try again later.");
});

test("restrict and recurring flags parse strictly with safe defaults", () => {
  assert.equal(restrictChannels({}), false);
  assert.equal(restrictChannels({ PAYSTACK_RESTRICT_CHANNELS: "TRUE" }), true);
  assert.equal(recurringEnabled({}), false);
  assert.equal(recurringEnabled({ PAYSTACK_RECURRING_ENABLED: " true " }), true);
  assert.equal(recurringEnabled({ PAYSTACK_RECURRING_ENABLED: "no" }), false);
});

test("when the second attempt also fails, the donor sees the safe error and both attempts are logged", async () => {
  const { deps } = harness();
  let attempts = 0;
  const paystack = { ...deps.paystack, initialize: async () => { attempts += 1; throw new PaystackError("No active channel to process transaction. Please contact merchant", 400); } };
  const capture = captureConsole();
  let result;
  try { result = await startDonation({ ...base, channel: "other" }, { ...deps, restrictChannels: true, paystack, enabledChannels: ["card", "other"], enabledBankChannels: ["ussd"] }); } finally { capture.restore(); }
  assert.equal(attempts, 2);
  assert.equal(!result.ok && result.error, "Paystack could not start a secure checkout. Please try again later.");
  assert.deepEqual(capture.lines.map((line) => line.level), ["warn", "error"]);
  assert.match(capture.lines[1].text, /"channels":\["card"\]/);
});

test("appreciation details label amount, type, manage link and verified badge", async () => {
  const { appreciationDetails } = await import("../app/lib/donation-appreciation");
  const once = appreciationDetails({ reference: "c21_a", amount_kobo: 10000, currency: "NGN", frequency: "one-time" }, "tok");
  assert.equal(once.amount, "₦100 NGN");
  assert.equal(once.typeLabel, "One-time gift");
  assert.equal(once.manageHref, null);
  assert.equal(once.cadenceNote, null);
  assert.equal(once.badge, "Verified");
  const monthly = appreciationDetails({ reference: "c21_b", amount_kobo: 2500, currency: "USD", frequency: "monthly" }, "a b");
  assert.equal(monthly.amount, "$25 USD");
  assert.equal(monthly.typeLabel, "Monthly recurring subscription");
  assert.equal(monthly.manageHref, "/donate/manage?token=a%20b");
  assert.equal(appreciationDetails({ reference: "c21_b", amount_kobo: 2500, currency: "USD", frequency: "monthly" }, null).manageHref, null);
});
