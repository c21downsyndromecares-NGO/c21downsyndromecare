import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { checkLedgerReadiness, ledgerRpcProbeArgs, type LedgerProbe, type LedgerRpcProbe } from "@/lib/ledger-readiness";
import { envStatusGroups, requiredEnvMissing } from "@/lib/env-status";
import { parseEnabledBankChannels, parseEnabledChannels } from "@/lib/donation-config";
import { notice } from "@/lib/page-classes";

type LooseClient = { rpc(name: string, args: object): PromiseLike<{ error: { code?: string; message?: string } | null }>; from(table: string): { select(columns: string, options: { head: true }): { limit(count: number): PromiseLike<{ error: { code?: string; message?: string } | null }> } } };

function Mark({ state }: { state: "ok" | "bad" | "neutral" }) {
  return <span aria-hidden="true" className={state === "ok" ? "text-green-700 [[data-theme=dark]_&]:text-green-400" : state === "bad" ? "text-red-700 [[data-theme=dark]_&]:text-red-400" : "text-slate-500"}>{state === "ok" ? "✔️" : state === "bad" ? "❌" : "➖"}</span>;
}

export async function LedgerReadinessBanner() {
  const service = createSupabaseAdminClient() as unknown as LooseClient | null;
  const probe: LedgerProbe | null = service ? async (table, columns) => await service.from(table).select(columns, { head: true }).limit(1) : null;
  const rpcProbe: LedgerRpcProbe | null = service ? async () => await service.rpc("prepare_donation_intent", ledgerRpcProbeArgs) : null;
  const readiness = await checkLedgerReadiness(process.env, probe, rpcProbe);
  const channels = parseEnabledChannels(process.env);
  const bank = parseEnabledBankChannels(process.env);
  const groups = envStatusGroups(process.env);
  const blocked = requiredEnvMissing(groups).length > 0;
  const ready = readiness.ready && !blocked;
  const problems = readiness.schema?.problems ?? [];
  return <div className={notice} role={ready ? "status" : "alert"} data-testid="ledger-readiness">
    <p><strong>{ready ? "Donation ledger and Paystack are ready." : blocked && readiness.ready ? "A required environment variable is missing. Donors cannot start a payment until this is fixed." : "Donation ledger is not ready. Donors cannot start a payment until this is fixed."}</strong></p>
    {groups.map((group) => <section key={group.id} data-testid={`env-group-${group.id}`}>
      <h3>{group.title}</h3>
      <p>{group.description}</p>
      <ul>{group.items.map((entry) => <li key={entry.name}><Mark state={entry.configured ? "ok" : group.id === "optional" ? "neutral" : "bad"} /> <code>{entry.name}</code>: {entry.value ? entry.value : entry.configured ? "configured" : group.id === "optional" ? "not set" : "missing"}{entry.note ? ` (${entry.note})` : ""}</li>)}</ul>
    </section>)}
    <h3>Ledger and Paystack checks</h3>
    <ul>
      <li><Mark state={readiness.schema?.ok ? "ok" : "bad"} /> Donation tables and columns: {readiness.schema === null ? "not checked (service credentials missing)" : readiness.schema.ok ? "present" : "problem found"}</li>
      <li><Mark state={readiness.rpc?.ok ? "ok" : "bad"} /> <code>prepare_donation_intent</code> RPC: {readiness.rpc === null ? "not checked" : readiness.rpc.ok ? "callable by the service role" : `not callable (${readiness.rpc.code ?? readiness.rpc.kind})`}</li>
      <li data-testid="paystack-channels">Paystack channels sent: {["card", "apple_pay", "google_pay"].map((id) => `${id} ${channels.includes(id as never) ? "enabled" : "off"}`).join(", ")}. Bank options ({bank.length > 0 ? bank.join(", ") : "none"}) are grouped under one button. Wallets and bank options stay off until <code>PAYSTACK_ENABLED_CHANNELS</code> lists them (one-time gifts only).</li>
      <li>Paystack webhook URL cannot be detected from the server: set it in the Paystack Dashboard to <code>/api/webhooks/paystack</code> on your site URL.</li>
    </ul>
    {problems.length > 0 && <ul>{problems.map((problem) => <li key={problem.table}><code>{problem.table}</code>: {problem.kind === "schema" ? "schema object missing" : problem.kind === "permission" ? "permission denied (check GRANT/RLS)" : problem.kind === "auth" ? "service key rejected" : "temporarily unreachable or unexpected error"} ({problem.code}{problem.target ? `, ${problem.target}` : ""})</li>)}</ul>}
    {readiness.pendingMigrations.length > 0 && <p>Pending migration{readiness.pendingMigrations.length === 1 ? "" : "s"}: {readiness.pendingMigrations.map((name) => <code key={name}>supabase/migrations/{name} </code>)}. Apply in order in the Supabase SQL editor or with <code>supabase db push</code>.</p>}
  </div>;
}
