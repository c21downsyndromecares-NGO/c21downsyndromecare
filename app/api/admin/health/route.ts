import { getAdminSession } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { ledgerRpcProbeArgs } from "@/lib/ledger-readiness";
import { buildHealthChecks, createHealthHandler, runHealthChecks, type HealthDeps } from "@/lib/sitewide-health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LooseClient = { rpc(name: string, args: object): PromiseLike<{ error: { code?: string; message?: string } | null }>; from(table: string): { select(columns: string, options: { head: true }): { limit(count: number): PromiseLike<{ error: { code?: string; message?: string } | null }> } } };

export const GET = createHealthHandler({
  getSession: getAdminSession,
  async run(request) {
    const origin = new URL(request.url).origin;
    const service = createSupabaseAdminClient() as unknown as LooseClient | null;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    const deps: HealthDeps = {
      env: process.env,
      probe: service ? async (table, columns) => await service.from(table).select(columns, { head: true }).limit(1) : null,
      rpcProbe: service ? async () => await service.rpc("prepare_donation_intent", ledgerRpcProbeArgs) : null,
      authHealth: url && anon ? async () => (await fetch(`${url}/auth/v1/health`, { headers: { apikey: anon }, cache: "no-store", signal: AbortSignal.timeout(3500) })).ok : null,
      fetchPage: async (path) => {
        const response = await fetch(`${origin}${path}`, { cache: "no-store", redirect: "follow", signal: AbortSignal.timeout(3500) });
        return { status: response.status, html: await response.text() };
      },
    };
    return runHealthChecks(buildHealthChecks(deps));
  },
});
