import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { checkLedgerReadiness, ledgerRpcProbeArgs, type LedgerProbe, type LedgerRpcProbe } from "@/lib/ledger-readiness";
import { envStatusGroups, requiredEnvMissing } from "@/lib/env-status";
import { parseEnabledBankChannels, parseEnabledChannels } from "@/lib/donation-config";
import { LedgerReadinessView } from "./LedgerReadinessView";

type LooseClient = { rpc(name: string, args: object): PromiseLike<{ error: { code?: string; message?: string } | null }>; from(table: string): { select(columns: string, options: { head: true }): { limit(count: number): PromiseLike<{ error: { code?: string; message?: string } | null }> } } };

export async function LedgerReadinessBanner() {
  const service = createSupabaseAdminClient() as unknown as LooseClient | null;
  const probe: LedgerProbe | null = service ? async (table, columns) => await service.from(table).select(columns, { head: true }).limit(1) : null;
  const rpcProbe: LedgerRpcProbe | null = service ? async () => await service.rpc("prepare_donation_intent", ledgerRpcProbeArgs) : null;
  const readiness = await checkLedgerReadiness(process.env, probe, rpcProbe);
  const groups = envStatusGroups(process.env);
  const blocked = requiredEnvMissing(groups).length > 0;
  return <LedgerReadinessView readiness={readiness} groups={groups} blocked={blocked} ready={readiness.ready && !blocked}
    channels={parseEnabledChannels(process.env)} bank={parseEnabledBankChannels(process.env)} />;
}
