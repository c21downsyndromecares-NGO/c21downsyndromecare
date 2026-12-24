// Pure helpers (no server-only imports) so the donation ledger guard can be unit tested.
export const requiredDonationMigration = "202612230005_c21_donate_multicurrency.sql";

export type LedgerFailureKind = "env" | "schema" | "permission" | "auth" | "transient" | "unknown";
export type LedgerFailure = { kind: LedgerFailureKind; code: string; target: string | null; hint: string };
type ErrorLike = { code?: unknown; message?: unknown; status?: unknown };

export const ledgerDonorMessages: Record<LedgerFailureKind, string> = {
  env: "Secure donation checkout is not configured yet. No payment was started.",
  schema: "The C21 donation ledger is not ready. No payment was started.",
  permission: "The C21 donation ledger is not ready. No payment was started.",
  auth: "The C21 donation ledger is not ready. No payment was started.",
  unknown: "The C21 donation ledger is not ready. No payment was started.",
  transient: "The donation ledger is temporarily unavailable. No payment was started. Please try again in a moment.",
};

const identifier = /['"]?([A-Za-z_][\w]*(?:\.[A-Za-z_][\w]*)?)['"]?/;
const targetFrom = (message: string, pattern: RegExp) => message.match(pattern)?.[1]?.match(identifier)?.[1] ?? null;

export function classifyLedgerError(error: unknown): LedgerFailure {
  const { code: rawCode, message: rawMessage, status } = (typeof error === "object" && error ? error : {}) as ErrorLike;
  const code = typeof rawCode === "string" ? rawCode : "";
  const message = typeof rawMessage === "string" ? rawMessage : error instanceof Error ? error.message : "";
  if (code === "PGRST205" || code === "42P01") {
    return { kind: "schema", code, target: targetFrom(message, /(?:table|relation)\s+('[^']+'|"[^"]+"|[\w.]+)/i), hint: `Apply ${requiredDonationMigration} (and earlier migrations) to the Supabase project.` };
  }
  if (code === "PGRST204" || code === "42703") {
    return { kind: "schema", code, target: targetFrom(message, /column\s+('[^']+'|"[^"]+"|[\w.]+)|the\s+('[^']+')\s+column/i), hint: `A donation column is missing. Apply ${requiredDonationMigration}.` };
  }
  if (code === "PGRST202" || code === "42883") {
    return { kind: "schema", code, target: targetFrom(message, /function\s+('[^']+'|"[^"]+"|[\w.]+)/i), hint: `A donation function is missing or has a stale signature. Apply ${requiredDonationMigration}.` };
  }
  if (code === "42501" || /permission denied/i.test(message)) {
    return { kind: "permission", code: code || "permission-denied", target: targetFrom(message, /(?:table|relation|function)\s+('[^']+'|"[^"]+"|[\w.]+)/i), hint: "The service role lacks GRANT/RLS access to a donation object. Re-run the migration grants." };
  }
  if (code === "PGRST301" || code === "PGRST302" || status === 401 || /invalid api key|jwt/i.test(message)) {
    return { kind: "auth", code: code || "401", target: null, hint: "SUPABASE_SERVICE_ROLE_KEY was rejected. Check it belongs to the same project as NEXT_PUBLIC_SUPABASE_URL." };
  }
  if (/^08|^57|^53/.test(code) || /^PGRST00[0-3]$/.test(code) || (typeof status === "number" && status >= 500) || /fetch failed|timeout|ECONN|ENOTFOUND|network/i.test(message)) {
    return { kind: "transient", code: code || "network", target: null, hint: "Supabase was unreachable or overloaded. Retry; check project status if it persists." };
  }
  return { kind: "unknown", code: code || "unknown", target: null, hint: "Unexpected ledger error; check the Supabase logs for prepare_donation_intent." };
}

export function missingLedgerEnv(env: Record<string, string | undefined>): string[] {
  return ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "PAYSTACK_SECRET_KEY"].filter((name) => !env[name]);
}

// Operator-only diagnostics: never include donor data or the raw error message.
export function logLedgerFailure(stage: string, failure: LedgerFailure, missingEnv: string[] = []): void {
  console.error("[donate:ledger]", JSON.stringify({ stage, kind: failure.kind, code: failure.code, target: failure.target, missingEnv, hint: failure.hint }));
}

export type ProbeResult = { error: { code?: string; message?: string } | null };
export type LedgerProbe = (table: string, columns: string) => Promise<ProbeResult>;

export const ledgerSchemaChecks: ReadonlyArray<{ table: string; columns: string }> = [
  { table: "donors", columns: "id,email,full_name" },
  { table: "donations", columns: "reference,status,frequency,channel,reconciled_at,subscription_id,public_anonymous" },
  { table: "donation_plans", columns: "id,currency,amount_kobo,interval,provider_plan_code" },
  { table: "donor_subscriptions", columns: "id,status,email_token,next_payment_at" },
  { table: "webhook_events", columns: "payload_hash" },
];

export type LedgerReadiness = {
  ready: boolean;
  env: { name: string; configured: boolean }[];
  schema: { ok: boolean; problems: { table: string; kind: LedgerFailureKind; code: string; target: string | null }[] } | null;
  pendingMigration: string | null;
};

export async function checkLedgerReadiness(env: Record<string, string | undefined>, probe: LedgerProbe | null): Promise<LedgerReadiness> {
  const missing = missingLedgerEnv(env);
  const envStatus = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "PAYSTACK_SECRET_KEY"].map((name) => ({ name, configured: !missing.includes(name) }));
  if (!probe || missing.includes("SUPABASE_SERVICE_ROLE_KEY") || missing.includes("NEXT_PUBLIC_SUPABASE_URL")) {
    return { ready: false, env: envStatus, schema: null, pendingMigration: null };
  }
  const problems: NonNullable<LedgerReadiness["schema"]>["problems"] = [];
  for (const check of ledgerSchemaChecks) {
    let result: ProbeResult;
    try { result = await probe(check.table, check.columns); } catch (error) { result = { error: { message: error instanceof Error ? error.message : "probe failed" } }; }
    if (!result.error) continue;
    const failure = classifyLedgerError(result.error);
    problems.push({ table: check.table, kind: failure.kind, code: failure.code, target: failure.target });
  }
  const needsMigration = problems.some((problem) => problem.kind === "schema");
  return { ready: missing.length === 0 && problems.length === 0, env: envStatus, schema: { ok: problems.length === 0, problems }, pendingMigration: needsMigration ? requiredDonationMigration : null };
}
