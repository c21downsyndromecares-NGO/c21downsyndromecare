// Pure sitewide health helpers (no server-only imports) so aggregation, sanitisation and the auth guard can be unit tested.
// Nothing here returns key values, raw error messages or stack traces: only fixed, human-readable diagnostics.
import { parseSupportedCurrencies } from "./donation-config";
import { checkLedgerReadiness, type LedgerReadiness } from "./ledger-readiness";

export type HealthStatus = "healthy" | "degraded" | "critical";
export type HealthCheckResult = { id: string; label: string; status: HealthStatus; summary: string; actionHint: string; latencyMs: number };
export type HealthReport = { status: HealthStatus; checkedAt: string; checks: HealthCheckResult[] };
export type CheckOutcome = { status: HealthStatus; summary: string; actionHint: string };
export type CheckDefinition = { id: string; label: string; run: () => Promise<CheckOutcome> };
type Env = Record<string, string | undefined>;

export const CHECK_TIMEOUT_MS = 4000;
const set = (env: Env, name: string) => Boolean(env[name]?.trim());
const none = "No action needed.";

export function aggregateStatus(checks: ReadonlyArray<Pick<HealthCheckResult, "status">>): HealthStatus {
  if (checks.some((check) => check.status === "critical")) return "critical";
  if (checks.some((check) => check.status === "degraded")) return "degraded";
  return "healthy";
}

class CheckTimeout extends Error {}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new CheckTimeout()), ms); });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

const sanitize = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 300);

// Every check runs concurrently with its own timeout, so one slow or throwing dependency cannot hang or fail the report.
export async function runHealthChecks(definitions: CheckDefinition[], options: { timeoutMs?: number; now?: () => Date } = {}): Promise<HealthReport> {
  const timeoutMs = options.timeoutMs ?? CHECK_TIMEOUT_MS;
  const settled = await Promise.allSettled(definitions.map(async (definition) => {
    const started = Date.now();
    const outcome = await withTimeout(Promise.resolve().then(definition.run), timeoutMs);
    return { outcome, latencyMs: Date.now() - started };
  }));
  const checks = settled.map((result, index): HealthCheckResult => {
    const { id, label } = definitions[index];
    if (result.status === "fulfilled") {
      const { outcome, latencyMs } = result.value;
      return { id, label, status: outcome.status, summary: sanitize(outcome.summary), actionHint: sanitize(outcome.actionHint), latencyMs };
    }
    const timedOut = result.reason instanceof CheckTimeout;
    return timedOut
      ? { id, label, status: "degraded", summary: "The check did not respond in time.", actionHint: "Refresh to retry. If it persists, check the provider's status page.", latencyMs: timeoutMs }
      : { id, label, status: "critical", summary: "The check could not complete.", actionHint: "Check the server logs for this subsystem.", latencyMs: 0 };
  });
  return { status: aggregateStatus(checks), checkedAt: (options.now?.() ?? new Date()).toISOString(), checks };
}

export function checkPaystackConfig(env: Env): CheckOutcome {
  const secret = env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret) return { status: "critical", summary: "The Paystack secret key is not configured.", actionHint: "Set the Paystack secret key on the server. Donations cannot start without it." };
  if (!/^sk_(test|live)_/.test(secret)) return { status: "critical", summary: "The Paystack secret key does not look valid.", actionHint: "Copy the secret key (sk_test_… or sk_live_…) from the Paystack dashboard." };
  const mode = secret.startsWith("sk_live_") ? "live" : "test";
  const publicKey = env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY?.trim();
  if (publicKey && !/^pk_(test|live)_/.test(publicKey)) return { status: "degraded", summary: "The Paystack public key does not look valid.", actionHint: "Fix or unset the public key; hosted checkout is used while it is missing." };
  if (publicKey && !publicKey.startsWith(`pk_${mode}_`)) return { status: "degraded", summary: "Paystack public and secret keys are from different modes.", actionHint: "Use matching test or live keys for both." };
  const rawCurrencies = env.PAYSTACK_SUPPORTED_CURRENCIES?.trim();
  if (rawCurrencies) {
    const requested = rawCurrencies.split(",").map((item) => item.trim()).filter(Boolean);
    const accepted = parseSupportedCurrencies(rawCurrencies);
    const unsupported = requested.filter((item) => !accepted.includes(item.toUpperCase() as never));
    if (unsupported.length) return { status: "degraded", summary: `Some configured currencies are not supported: ${unsupported.join(", ").slice(0, 60)}.`, actionHint: "Use only NGN, USD, GHS, KES, ZAR or XOF in the supported currencies setting." };
  }
  return { status: "healthy", summary: `Paystack keys are configured (${mode} mode). Currencies: ${parseSupportedCurrencies(rawCurrencies).join(", ")}.`, actionHint: none };
}

export function checkTurnstileConfig(env: Env): CheckOutcome {
  const site = set(env, "NEXT_PUBLIC_TURNSTILE_SITE_KEY");
  const secret = set(env, "TURNSTILE_SECRET_KEY");
  if (site && secret) return { status: "healthy", summary: "Turnstile site and secret keys are configured.", actionHint: none };
  const missing = !site && !secret ? "site and secret keys are" : site ? "secret key is" : "site key is";
  return { status: "critical", summary: `The Turnstile ${missing} not configured.`, actionHint: "Add both Turnstile keys from the Cloudflare dashboard. Donation and form submissions are blocked without spam protection." };
}

export function checkResendConfig(env: Env): CheckOutcome {
  const key = env.RESEND_API_KEY?.trim();
  if (!key) return { status: "critical", summary: "The Resend API key is not configured.", actionHint: "Set the Resend API key. Receipts and notifications cannot be sent." };
  if (!key.startsWith("re_")) return { status: "critical", summary: "The Resend API key does not look valid.", actionHint: "Copy a key starting with re_ from the Resend dashboard." };
  if (!set(env, "C21_RECEIPT_FROM") && !set(env, "RESEND_FROM_DONATIONS")) return { status: "degraded", summary: "The Resend API key is set but no sender address is configured.", actionHint: "Set a verified sender address for receipts." };
  return { status: "healthy", summary: "Resend API key and sender are configured.", actionHint: none };
}

export function summariseLedger(readiness: LedgerReadiness): CheckOutcome {
  if (readiness.ready) return { status: "healthy", summary: "Donation ledger schema and checkout settings are ready.", actionHint: none };
  const transient = readiness.schema?.problems.length && readiness.schema.problems.every((problem) => problem.kind === "transient");
  if (transient) return { status: "degraded", summary: "The donation ledger is temporarily unreachable.", actionHint: "Refresh shortly. Donations may fail until it recovers." };
  const migrations = readiness.pendingMigrations.length ? ` Pending migrations: ${readiness.pendingMigrations.join(", ")}.` : "";
  return { status: "critical", summary: "The donation ledger is not ready.", actionHint: `Donation ledger table/env not ready — donations are paused.${migrations} See the donation readiness panel below.` };
}

export type ProbeError = { code?: string; message?: string } | null;
export type HealthDeps = {
  env: Env;
  probe: ((table: string, columns: string) => Promise<{ error: ProbeError }>) | null;
  rpcProbe: (() => Promise<{ error: ProbeError }>) | null;
  authHealth: (() => Promise<boolean>) | null;
  fetchPage: (path: string) => Promise<{ status: number; html: string }>;
};

async function checkSupabase(deps: HealthDeps): Promise<CheckOutcome> {
  const missing = !deps.probe || !set(deps.env, "NEXT_PUBLIC_SUPABASE_URL") || !set(deps.env, "NEXT_PUBLIC_SUPABASE_ANON_KEY") || !set(deps.env, "SUPABASE_SERVICE_ROLE_KEY");
  if (missing) return { status: "critical", summary: "Supabase is not fully configured.", actionHint: "Set the Supabase URL, anon key and service role key on the server." };
  const [pages, sections, auth] = await Promise.all([
    deps.probe!("cms_pages", "id,slug,status"), deps.probe!("cms_sections", "id,page_id,section_type"), deps.authHealth ? deps.authHealth().catch(() => false) : Promise.resolve(true),
  ]);
  if (!auth) return { status: "critical", summary: "Supabase Auth did not respond.", actionHint: "Admin sign-in may fail. Check the Supabase project status." };
  const failed = [pages, sections].find((result) => result.error);
  if (failed?.error) {
    const code = failed.error.code ?? "";
    const schema = code === "PGRST205" || code === "42P01" || code === "42703";
    return { status: "critical", summary: schema ? "Core content tables are missing." : "The database rejected or could not serve a content query.", actionHint: schema ? "Apply the CMS migrations to the Supabase project." : "Check the Supabase project status and that the service role key matches the project URL." };
  }
  return { status: "healthy", summary: "Database and Auth respond; content tables are ready.", actionHint: none };
}

async function checkNewsletter(deps: HealthDeps): Promise<CheckOutcome> {
  const serverReady = deps.probe && set(deps.env, "NEXT_PUBLIC_SUPABASE_URL") && set(deps.env, "SUPABASE_SERVICE_ROLE_KEY");
  if (!serverReady) return { status: "critical", summary: "Newsletter signups cannot be stored: Supabase is not fully configured.", actionHint: "Set the Supabase URL and service role key. Visitors currently see a polite 'try again' message." };
  const [subscribers, campaigns] = await Promise.all([
    deps.probe!("newsletter_subscribers", "id,email,status,subscribed_at,unsubscribed_at,unsubscribe_token,consent"),
    deps.probe!("newsletter_campaigns", "id,subject,status,recipient_count,sent_count"),
  ]);
  const failed = [subscribers, campaigns].find((result) => result.error)?.error;
  if (failed) {
    const schema = ["PGRST205", "42P01", "42703"].includes(failed.code ?? "");
    return { status: "critical", summary: schema ? "Newsletter tables are missing, so signups are failing." : "The database could not serve a newsletter query.", actionHint: schema ? "Apply the newsletter_outreach migration (newsletter_subscribers and newsletter_campaigns) to the Supabase project." : "Check the Supabase project status and the service role key." };
  }
  const key = deps.env.RESEND_API_KEY?.trim();
  const sender = set(deps.env, "RESEND_FROM_NEWSLETTER") || set(deps.env, "C21_RECEIPT_FROM") || set(deps.env, "RESEND_FROM_DONATIONS");
  if (!key || !key.startsWith("re_") || !sender) return { status: "degraded", summary: "Signups are saved, but welcome emails and admin outreach cannot be sent: Resend key or sender address is missing.", actionHint: "Set RESEND_API_KEY and a verified sender (RESEND_FROM_NEWSLETTER or C21_RECEIPT_FROM)." };
  return { status: "healthy", summary: "Subscriber tables are ready and Resend is configured for welcome emails and outreach.", actionHint: none };
}

export const criticalRoutes = ["/", "/donate", "/faq"] as const;

async function checkRoutes(deps: HealthDeps): Promise<CheckOutcome> {
  const results = await Promise.all(criticalRoutes.map(async (path) => {
    try { const page = await deps.fetchPage(path); return { path, ok: page.status >= 200 && page.status < 300 && /<h1[\s>]/i.test(page.html) }; } catch { return { path, ok: false }; }
  }));
  const failing = results.filter((result) => !result.ok).map((result) => result.path);
  if (!failing.length) return { status: "healthy", summary: "Home, Donate and FAQ pages load with their main content.", actionHint: none };
  const core = failing.some((path) => path !== "/faq");
  return { status: core ? "critical" : "degraded", summary: `Page${failing.length > 1 ? "s" : ""} not loading cleanly: ${failing.join(", ")}.`, actionHint: "Open the page, check for a server error or missing published content, and review recent deployments." };
}

export function buildHealthChecks(deps: HealthDeps): CheckDefinition[] {
  return [
    { id: "supabase", label: "Database & Auth (Supabase)", run: () => checkSupabase(deps) },
    { id: "ledger", label: "Donation ledger", run: async () => summariseLedger(await checkLedgerReadiness(deps.env, deps.probe, deps.rpcProbe)) },
    { id: "paystack", label: "Paystack payments", run: async () => checkPaystackConfig(deps.env) },
    { id: "turnstile", label: "Spam protection (Turnstile)", run: async () => checkTurnstileConfig(deps.env) },
    { id: "resend", label: "Transactional email (Resend)", run: async () => checkResendConfig(deps.env) },
    { id: "newsletter", label: "Newsletter & Subscriber System", run: () => checkNewsletter(deps) },
    { id: "routes", label: "Public pages", run: () => checkRoutes(deps) },
  ];
}

const noStore = { "Cache-Control": "no-store, max-age=0" };

// The session check always runs first: unauthenticated callers never trigger a diagnostic or see any configuration detail.
export function createHealthHandler(options: { getSession: () => Promise<unknown>; run: (request: Request) => Promise<HealthReport> }) {
  return async function GET(request: Request): Promise<Response> {
    let session: unknown;
    try { session = await options.getSession(); } catch { session = null; }
    if (!session) return Response.json({ error: "Authentication required." }, { status: 401, headers: noStore });
    try { return Response.json(await options.run(request), { headers: noStore }); } catch { return Response.json({ error: "Health diagnostics are unavailable." }, { status: 500, headers: noStore }); }
  };
}
