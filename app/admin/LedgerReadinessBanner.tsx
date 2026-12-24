import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { checkLedgerReadiness, type LedgerProbe } from "@/lib/ledger-readiness";
import { notice } from "@/lib/page-classes";

type LooseClient = { from(table: string): { select(columns: string, options: { head: true }): { limit(count: number): PromiseLike<{ error: { code?: string; message?: string } | null }> } } };

export async function LedgerReadinessBanner() {
  const service = createSupabaseAdminClient() as unknown as LooseClient | null;
  const probe: LedgerProbe | null = service ? async (table, columns) => await service.from(table).select(columns, { head: true }).limit(1) : null;
  const readiness = await checkLedgerReadiness(process.env, probe);
  const problems = readiness.schema?.problems ?? [];
  return <div className={notice} role={readiness.ready ? "status" : "alert"} data-testid="ledger-readiness">
    <p><strong>{readiness.ready ? "Donation ledger and Paystack are ready." : "Donation ledger is not ready. Donors cannot start a payment until this is fixed."}</strong></p>
    <ul>
      {readiness.env.map((item) => <li key={item.name}><code>{item.name}</code>: {item.configured ? "configured" : "missing"}</li>)}
      <li>Donation tables and columns: {readiness.schema === null ? "not checked (service credentials missing)" : readiness.schema.ok ? "present" : "problem found"}</li>
    </ul>
    {problems.length > 0 && <ul>{problems.map((problem) => <li key={problem.table}><code>{problem.table}</code>: {problem.kind === "schema" ? "schema object missing" : problem.kind === "permission" ? "permission denied (check GRANT/RLS)" : problem.kind === "auth" ? "service key rejected" : "temporarily unreachable or unexpected error"} ({problem.code}{problem.target ? `, ${problem.target}` : ""})</li>)}</ul>}
    {readiness.pendingMigration && <p>Pending migration: <code>supabase/migrations/{readiness.pendingMigration}</code>. Apply it (and any earlier migrations) in the Supabase SQL editor or with <code>supabase db push</code>.</p>}
  </div>;
}
