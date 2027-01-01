import { envStatusGroups, requiredEnvMissing } from "../app/lib/env-status";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { startDonation, type FlowDeps } from "../app/lib/donation-flow";
import { checkLedgerReadiness, classifyLedgerError, ledgerDonorMessages, logLedgerFailure, missingLedgerEnv, requiredDonationMigration, requiredRpcMigration, ledgerRpcProbeArgs, interpretRpcProbe, ledgerChannel } from "../app/lib/ledger-readiness";

const input = { amount: 5000, currency: "NGN", frequency: "one-time" as const, channel: "card" as const, email: "donor@example.org", anonymous: false };

function depsFailing(error: unknown, initialized: unknown[] = []): FlowDeps {
  return {
    enabledCurrencies: ["NGN"], callbackUrl: "https://example.org/donate/callback", newReference: () => "c21_ref",
    paystack: { initialize: async (payload) => { initialized.push(payload); return { authorization_url: "u", access_code: "a", reference: "c21_ref" }; }, createPlan: async () => ({ plan_code: "P" }), verify: async () => ({}) as never },
    findPlan: async () => null, savePlan: async () => null,
    prepare: async () => { throw error; },
    loadDonation: async () => null, confirm: async () => "duplicate", recordSubscriptionEvent: async () => {},
  };
}

function captureErrors<T>(run: () => Promise<T>) {
  const original = console.error;
  const lines: unknown[][] = [];
  console.error = (...args: unknown[]) => { lines.push(args); };
  return run().then((value) => ({ value, lines }), (error) => { throw error; }).finally(() => { console.error = original; });
}

test("ledger errors are classified by failure mode", () => {
  assert.deepEqual(classifyLedgerError({ code: "PGRST205", message: "Could not find the table 'public.donor_subscriptions' in the schema cache" }).kind, "schema");
  assert.equal(classifyLedgerError({ code: "PGRST205", message: "Could not find the table 'public.donor_subscriptions' in the schema cache" }).target, "public.donor_subscriptions");
  assert.equal(classifyLedgerError({ code: "42703", message: 'column "channel" does not exist' }).kind, "schema");
  assert.equal(classifyLedgerError({ code: "PGRST202", message: "Could not find the function public.prepare_donation_intent(p_x) in the schema cache" }).kind, "schema");
  assert.equal(classifyLedgerError({ code: "42501", message: "permission denied for table donations" }).kind, "permission");
  assert.equal(classifyLedgerError({ message: "Invalid API key", status: 401 }).kind, "auth");
  assert.equal(classifyLedgerError(new TypeError("fetch failed")).kind, "transient");
  assert.equal(classifyLedgerError({ code: "PGRST002", message: "Could not query the database for the schema cache." }).kind, "transient");
  assert.equal(classifyLedgerError({ code: "XX999", message: "boom" }).kind, "unknown");
  assert.match(classifyLedgerError({ code: "PGRST205", message: "x" }).hint, new RegExp(requiredDonationMigration));
});

test("a missing table logs a structured [donate:ledger] entry but shows donors only plain English", async () => {
  const initialized: unknown[] = [];
  const secret = 'relation "public.donations" does not exist; SELECT * FROM donors';
  const { value, lines } = await captureErrors(() => startDonation(input, depsFailing({ code: "42P01", message: secret }, initialized)));
  assert.equal(value.ok, false);
  if (value.ok) return;
  assert.equal(value.status, 503);
  assert.equal(value.error, "The Chromosome 21 Down Syndrome Care Foundation donation ledger is not ready. No payment was started.");
  assert.doesNotMatch(value.error, /relation|SELECT|donations|42P01/i);
  assert.equal(initialized.length, 0, "Paystack must not be called when the ledger is not ready");
  assert.equal(lines.length, 1);
  assert.equal(lines[0][0], "[donate:ledger]");
  const logged = JSON.parse(String(lines[0][1]));
  assert.equal(logged.kind, "schema");
  assert.equal(logged.code, "42P01");
  assert.equal(logged.target, "public.donations");
  assert.ok(!JSON.stringify(logged).includes("donor@example.org"), "no donor data in logs");
  assert.ok(!JSON.stringify(logged).includes("SELECT"), "no raw SQL in logs");
});

test("transient failures get a retry message and permission failures stay generic", async () => {
  const transient = await captureErrors(() => startDonation(input, depsFailing(new TypeError("fetch failed"))));
  assert.equal(transient.value.ok === false && transient.value.error, ledgerDonorMessages.transient);
  assert.equal(JSON.parse(String(transient.lines[0][1])).kind, "transient");
  const denied = await captureErrors(() => startDonation(input, depsFailing({ code: "42501", message: "permission denied for table donations" })));
  assert.equal(denied.value.ok === false && denied.value.error, ledgerDonorMessages.permission);
  assert.equal(JSON.parse(String(denied.lines[0][1])).kind, "permission");
});

test("missing env vars are named in the log and readiness result, never their values", async () => {
  const env = { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", PAYSTACK_SECRET_KEY: "sk_secret" };
  assert.deepEqual(missingLedgerEnv(env), ["SUPABASE_SERVICE_ROLE_KEY"]);
  const { lines } = await captureErrors(async () => logLedgerFailure("configuration", { kind: "env", code: "missing-env", target: null, hint: "h" }, missingLedgerEnv(env)));
  assert.match(String(lines[0][1]), /SUPABASE_SERVICE_ROLE_KEY/);
  assert.ok(!String(lines[0][1]).includes("sk_secret"));
  const readiness = await checkLedgerReadiness(env, null);
  assert.equal(readiness.ready, false);
  assert.equal(readiness.schema, null);
  assert.deepEqual(readiness.env.filter((item) => !item.configured).map((item) => item.name), ["SUPABASE_SERVICE_ROLE_KEY"]);
});

test("readiness reports the pending migration when schema objects are missing and is ready otherwise", async () => {
  const env = { NEXT_PUBLIC_SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k", PAYSTACK_SECRET_KEY: "p" };
  const missing = await checkLedgerReadiness(env, async (table) => table === "donor_subscriptions" ? { error: { code: "PGRST205", message: "Could not find the table 'public.donor_subscriptions'" } } : { error: null });
  assert.equal(missing.ready, false);
  assert.deepEqual(missing.pendingMigrations, [requiredDonationMigration]);
  assert.deepEqual(missing.schema?.problems.map((problem) => problem.table), ["donor_subscriptions"]);
  const denied = await checkLedgerReadiness(env, async () => ({ error: { code: "42501", message: "permission denied for table donors" } }));
  assert.deepEqual(denied.pendingMigrations, []);
  assert.equal(denied.schema?.problems[0].kind, "permission");
  const ready = await checkLedgerReadiness(env, async () => ({ error: null }));
  assert.equal(ready.ready, true);
  assert.deepEqual(ready.pendingMigrations, []);
  assert.ok(existsSync(`supabase/migrations/${requiredDonationMigration}`), "the named migration exists in the repo");
});

test("RPC probe distinguishes a callable function from a missing or role-rejecting one", async () => {
  const env = { NEXT_PUBLIC_SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k", PAYSTACK_SECRET_KEY: "p" };
  const tablesOk = async () => ({ error: null });
  const callable = await checkLedgerReadiness(env, tablesOk, async () => ({ error: { code: "P0001", message: "invalid pending donation" } }));
  assert.equal(callable.ready, true);
  assert.equal(callable.rpc?.ok, true);
  const roleRejected = await checkLedgerReadiness(env, tablesOk, async () => ({ error: { code: "P0001", message: "service role required" } }));
  assert.equal(roleRejected.ready, false);
  assert.deepEqual(roleRejected.pendingMigrations, [requiredRpcMigration]);
  const missing = await checkLedgerReadiness(env, tablesOk, async () => ({ error: { code: "PGRST202", message: "Could not find the function public.prepare_donation_intent" } }));
  assert.deepEqual(missing.pendingMigrations, [requiredRpcMigration]);
  const transient = await checkLedgerReadiness(env, tablesOk, async () => ({ error: { message: "fetch failed" } }));
  assert.deepEqual(transient.pendingMigrations, []);
  assert.equal(interpretRpcProbe({ error: null }).ok, true);
  assert.equal(classifyLedgerError({ code: "P0001", message: "service role required" }).kind, "schema");
});

test("RPC probe arguments and the migration agree with what startDonation sends", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync(`supabase/migrations/${requiredRpcMigration}`, "utf8");
  const declared = [...sql.match(/prepare_donation_intent\(([^)]*)\) returns uuid/)![1].matchAll(/(p_\w+)\s+(\w+)/g)].map((match) => match[1]);
  const service = readFileSync("app/lib/donation-service.server.ts", "utf8");
  const sent = [...service.match(/rpc\("prepare_donation_intent", \{([^}]*)\}/)![1].matchAll(/(p_\w+):/g)].map((match) => match[1]);
  assert.deepEqual([...sent].sort(), [...declared].sort());
  assert.deepEqual(Object.keys(ledgerRpcProbeArgs).sort(), [...declared].sort());
  assert.match(sql, /security definer set search_path = public/);
  assert.match(sql, /grant execute on function public\.prepare_donation_intent\([^)]*\) to service_role/);
  assert.match(sql, /notify pgrst, 'reload schema'/);
  assert.match(sql, /request\.jwt\.claims/);
});

test("bank channel migration allows the grouped bank option and reloads the schema", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync("supabase/migrations/202612240002_allow_bank_donation_channel.sql", "utf8");
  assert.match(sql, /prepare_donation_intent/);
  assert.match(sql, /''google_pay'', ''bank''\)/);
  assert.match(sql, /notify pgrst, 'reload schema'/);
});

test("every donation channel is stored as a value prepare_donation_intent accepts", async () => {
  const { readFileSync } = await import("node:fs");
  const base = readFileSync(`supabase/migrations/${requiredRpcMigration}`, "utf8");
  const accepted = [...base.match(/p_channel not in \(([^)]*)\)/)![1].matchAll(/'(\w+)'/g)].map((match) => match[1]);
  accepted.push("bank"); // added by 202612240002
  for (const channel of ["card", "other", "apple_pay", "google_pay", "bank"] as const) assert.ok(accepted.includes(ledgerChannel(channel)), channel);
  assert.match(readFileSync("app/lib/donation-service.server.ts", "utf8"), /p_channel: ledgerChannel\(input\.channel\)/);
});

test("rejected values and stale constraints are distinguished from transient errors and still fail closed", async () => {
  assert.equal(classifyLedgerError({ code: "P0001", message: "invalid pending donation" }).kind, "rejected");
  assert.equal(classifyLedgerError({ code: "23514", message: 'violates check constraint "donations_currency_check"' }).kind, "schema");
  assert.equal(classifyLedgerError({ code: "40001", message: "could not serialize access" }).kind, "transient");
  const initialized: unknown[] = [];
  const { value } = await captureErrors(() => startDonation(input, depsFailing({ code: "P0001", message: "invalid pending donation" }, initialized)));
  assert.equal(value.ok === false && value.error, ledgerDonorMessages.rejected);
  assert.equal(initialized.length, 0);
});

test("env status groups by importance, never expose secret values, and report missing required variables", () => {
  const none = envStatusGroups({});
  assert.deepEqual(none.map((group) => group.id), ["required", "flow", "optional"]);
  assert.deepEqual(requiredEnvMissing(none), ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "PAYSTACK_SECRET_KEY", "NEXT_PUBLIC_TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"]);
  assert.deepEqual(none[1].items.map((item) => item.name), ["NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "RESEND_API_KEY", "C21_RECEIPT_FROM"]);
  assert.equal(none[2].items.find((item) => item.name === "PAYSTACK_SUPPORTED_CURRENCIES")?.value, "NGN,USD (default)");
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service-secret", PAYSTACK_SECRET_KEY: "sk_live_secret",
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "0xSITE", TURNSTILE_SECRET_KEY: "turnstile-secret", RESEND_API_KEY: "re_secret", PAYSTACK_ENABLED_CHANNELS: " card,ussd ",
  };
  const groups = envStatusGroups(env);
  assert.deepEqual(requiredEnvMissing(groups), []);
  assert.equal(groups[1].items.find((item) => item.name === "RESEND_API_KEY")?.configured, true);
  assert.equal(groups[1].items.find((item) => item.name === "C21_RECEIPT_FROM")?.configured, false);
  assert.equal(groups[2].items.find((item) => item.name === "PAYSTACK_ENABLED_CHANNELS")?.value, "card,ussd");
  const serialised = JSON.stringify(groups);
  for (const secret of ["service-secret", "sk_live_secret", "turnstile-secret", "re_secret"]) assert.equal(serialised.includes(secret), false);
});
