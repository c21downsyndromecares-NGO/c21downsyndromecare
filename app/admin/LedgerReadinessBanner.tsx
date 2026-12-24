import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { checkLedgerReadiness, ledgerRpcProbeArgs, type LedgerProbe, type LedgerRpcProbe } from "@/lib/ledger-readiness";
import { parseEnabledBankChannels, parseEnabledChannels } from "@/lib/donation-config";
import { notice } from "@/lib/page-classes";

type LooseClient = { rpc(name: string, args: object): PromiseLike<{ error: { code?: string; message?: string } | null }>; from(table: string): { select(columns: string, options: { head: true }): { limit(count: number): PromiseLike<{ error: { code?: string; message?: string } | null }> } } };

export async function LedgerReadinessBanner() {
  const service = createSupabaseAdminClient() as unknown as LooseClient | null;
  const probe: LedgerProbe | null = service ? async (table, columns) => await service.from(table).select(columns, { head: true }).limit(1) : null;
  const rpcProbe: LedgerRpcProbe | null = service ? async () => await service.rpc("prepare_donation_intent", ledgerRpcProbeArgs) : null;
  const readiness = await checkLedgerReadiness(process.env, probe, rpcProbe);
  const channels = parseEnabledChannels(process.env);
  const bank = parseEnabledBankChannels(process.env);
  const problems = readiness.schema?.problems ?? [];
  return <div className={notice} role={readiness.ready ? "status" : "alert"} data-testid="ledger-readiness">
    <p><strong>{readiness.ready ? "Donation ledger and Paystack are ready." : "Donation ledger is not ready. Donors cannot start a payment until this is fixed."}</strong></p>
    <ul>
      {readiness.env.map((item) => <li key={item.name}><code>{item.name}</code>: {item.configured ? "configured" : "missing"}</li>)}
      <li>Donation tables and columns: {readiness.schema === null ? "not checked (service credentials missing)" : readiness.schema.ok ? "present" : "problem found"}</li>
      <li><code>prepare_donation_intent</code> RPC: {readiness.rpc === null ? "not checked" : readiness.rpc.ok ? "callable by the service role" : `not callable (${readiness.rpc.code ?? readiness.rpc.kind})`}</li>
      <li data-testid="paystack-channels">Paystack channels sent: {["card", "apple_pay", "google_pay"].map((id) => `${id} ${channels.includes(id as never) ? "enabled" : "off"}`).join(", ")}. Bank options ({bank.length > 0 ? bank.join(", ") : "none"}) are grouped under one button. Wallets and bank options stay off until <code>PAYSTACK_ENABLED_CHANNELS</code> lists them (one-time gifts only).</li>
    </ul>
    {problems.length > 0 && <ul>{problems.map((problem) => <li key={problem.table}><code>{problem.table}</code>: {problem.kind === "schema" ? "schema object missing" : problem.kind === "permission" ? "permission denied (check GRANT/RLS)" : problem.kind === "auth" ? "service key rejected" : "temporarily unreachable or unexpected error"} ({problem.code}{problem.target ? `, ${problem.target}` : ""})</li>)}</ul>}
    {readiness.pendingMigrations.length > 0 && <p>Pending migration{readiness.pendingMigrations.length === 1 ? "" : "s"}: {readiness.pendingMigrations.map((name) => <code key={name}>supabase/migrations/{name} </code>)}. Apply in order in the Supabase SQL editor or with <code>supabase db push</code>.</p>}
  </div>;
}
