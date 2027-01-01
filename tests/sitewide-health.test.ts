import assert from "node:assert/strict";
import test from "node:test";
import { aggregateStatus, buildHealthChecks, checkPaystackConfig, checkResendConfig, checkTurnstileConfig, createHealthHandler, runHealthChecks, summariseLedger, type HealthDeps, type HealthReport } from "../app/lib/sitewide-health";

const goodEnv = {
  NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-secret-value", SUPABASE_SERVICE_ROLE_KEY: "service-secret-value",
  PAYSTACK_SECRET_KEY: "sk_test_SECRETSECRET", NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY: "pk_test_PUBLICPUBLIC",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site-key-value", TURNSTILE_SECRET_KEY: "turnstile-secret-value", RESEND_API_KEY: "re_SECRETSECRET", C21_RECEIPT_FROM: "Care <a@b.org>",
};
const ok = async () => ({ error: null });
const goodDeps = (overrides: Partial<HealthDeps> = {}): HealthDeps => ({
  env: goodEnv, probe: ok, rpcProbe: async () => ({ error: { message: "invalid pending donation" } }), authHealth: async () => true,
  fetchPage: async () => ({ status: 200, html: "<main><h1>Hello</h1></main>" }), ...overrides,
});

test("health endpoint rejects unauthenticated callers without running diagnostics", async () => {
  let ran = false;
  for (const getSession of [async () => null, async () => { throw new Error("cookie store exploded"); }]) {
    const GET = createHealthHandler({ getSession, run: async () => { ran = true; return {} as HealthReport; } });
    const response = await GET(new Request("https://site.test/api/admin/health"));
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("cache-control"), "no-store, max-age=0");
    assert.deepEqual(await response.json(), { error: "Authentication required." });
  }
  assert.equal(ran, false);
});

test("health endpoint returns the report to admins and hides internal failures", async () => {
  const report: HealthReport = { status: "healthy", checkedAt: "2027-01-01T00:00:00.000Z", checks: [] };
  const good = await createHealthHandler({ getSession: async () => ({ role: "owner" }), run: async () => report })(new Request("https://site.test/x"));
  assert.deepEqual(await good.json(), report);
  const bad = await createHealthHandler({ getSession: async () => ({}), run: async () => { throw new Error("postgres://user:pw@host stack"); } })(new Request("https://site.test/x"));
  assert.equal(bad.status, 500);
  assert.doesNotMatch(JSON.stringify(await bad.json()), /postgres|pw@|stack/);
});

test("overall status aggregates healthy, degraded and critical", () => {
  assert.equal(aggregateStatus([]), "healthy");
  assert.equal(aggregateStatus([{ status: "healthy" }, { status: "healthy" }]), "healthy");
  assert.equal(aggregateStatus([{ status: "healthy" }, { status: "degraded" }]), "degraded");
  assert.equal(aggregateStatus([{ status: "degraded" }, { status: "critical" }, { status: "healthy" }]), "critical");
});

test("a fully configured site reports healthy with the documented shape", async () => {
  const report = await runHealthChecks(buildHealthChecks(goodDeps()), { now: () => new Date("2027-01-01T10:00:00Z") });
  assert.equal(report.status, "healthy");
  assert.equal(report.checkedAt, "2027-01-01T10:00:00.000Z");
  assert.deepEqual(report.checks.map((check) => check.id), ["supabase", "ledger", "paystack", "turnstile", "resend", "newsletter", "routes"]);
  for (const check of report.checks) {
    assert.deepEqual(Object.keys(check).sort(), ["actionHint", "id", "label", "latencyMs", "status", "summary"]);
    assert.equal(typeof check.latencyMs, "number");
  }
});

test("missing ledger schema is critical and says donations are paused", async () => {
  const report = await runHealthChecks(buildHealthChecks(goodDeps({ rpcProbe: async () => ({ error: { code: "PGRST202", message: "function missing" } }) })));
  const ledger = report.checks.find((check) => check.id === "ledger")!;
  assert.equal(ledger.status, "critical");
  assert.match(ledger.actionHint, /donations are paused/);
  assert.equal(report.status, "critical");
  assert.equal(summariseLedger({ ready: true, env: [], schema: null, rpc: null, pendingMigrations: [] }).status, "healthy");
});

test("a missing sender only degrades email, and a missing Turnstile key is critical", () => {
  assert.equal(checkResendConfig({ RESEND_API_KEY: "re_x" }).status, "degraded");
  assert.equal(checkResendConfig({}).status, "critical");
  assert.equal(checkTurnstileConfig({ NEXT_PUBLIC_TURNSTILE_SITE_KEY: "a" }).status, "critical");
  assert.equal(checkPaystackConfig({}).status, "critical");
  assert.equal(checkPaystackConfig({ PAYSTACK_SECRET_KEY: "sk_test_x", NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY: "pk_live_x" }).status, "degraded");
  assert.equal(checkPaystackConfig({ PAYSTACK_SECRET_KEY: "sk_test_x", PAYSTACK_SUPPORTED_CURRENCIES: "NGN,EUR" }).status, "degraded");
});

test("a failing FAQ page degrades, a failing home page is critical", async () => {
  const fetchPage = (bad: string) => async (path: string) => path === bad ? { status: 404, html: "" } : { status: 200, html: "<h1>ok</h1>" };
  assert.equal((await runHealthChecks(buildHealthChecks(goodDeps({ fetchPage: fetchPage("/faq") })))).checks.find((c) => c.id === "routes")!.status, "degraded");
  assert.equal((await runHealthChecks(buildHealthChecks(goodDeps({ fetchPage: fetchPage("/") })))).checks.find((c) => c.id === "routes")!.status, "critical");
});

test("a hung or throwing dependency cannot hang the report or leak its error", async () => {
  const started = Date.now();
  const report = await runHealthChecks([
    { id: "slow", label: "Slow", run: () => new Promise(() => {}) },
    { id: "boom", label: "Boom", run: async () => { throw new Error("connect ECONNREFUSED 10.0.0.5:5432 password=hunter2"); } },
    { id: "fine", label: "Fine", run: async () => ({ status: "healthy", summary: "ok", actionHint: "none" }) },
  ], { timeoutMs: 50 });
  assert.ok(Date.now() - started < 1000);
  assert.deepEqual(report.checks.map((check) => check.status), ["degraded", "critical", "healthy"]);
  assert.equal(report.status, "critical");
  assert.doesNotMatch(JSON.stringify(report), /ECONNREFUSED|10\.0\.0\.5|hunter2/);
});

test("reports never contain configured secret values", async () => {
  const thrown = goodDeps({ probe: async () => { throw new Error(`failed with ${goodEnv.SUPABASE_SERVICE_ROLE_KEY}`); } });
  const text = JSON.stringify(await runHealthChecks(buildHealthChecks(thrown)));
  for (const secret of Object.values(goodEnv)) assert.equal(text.includes(secret), false, `leaked ${secret}`);
});
