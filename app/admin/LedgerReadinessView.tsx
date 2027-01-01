import type { EnvGroup } from "@/lib/env-status";
import type { LedgerReadiness } from "@/lib/ledger-readiness";

type MarkState = "ok" | "bad" | "neutral";
export type LedgerReadinessViewProps = {
  readiness: LedgerReadiness; groups: EnvGroup[]; ready: boolean; blocked: boolean; channels: readonly string[]; bank: readonly string[];
};

const markLabel: Record<MarkState, string> = { ok: "OK", bad: "Problem", neutral: "Not set" };

// Filled green check / red cross / grey dash badges. SVG (not emoji) so the colour is always honoured, in light and dark themes.
function Mark({ state }: { state: MarkState }) {
  const tone = state === "ok" ? "bg-green-600 text-white" : state === "bad" ? "bg-red-600 text-white" : "bg-slate-300 text-slate-700 [[data-theme=dark]_&]:bg-slate-600 [[data-theme=dark]_&]:text-slate-100";
  const path = state === "ok" ? "M4.5 10.5l3.5 3.5 7.5-8" : state === "bad" ? "M5.5 5.5l9 9M14.5 5.5l-9 9" : "M5.5 10h9";
  return <span className={`mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full ${tone}`} data-mark={state}>
    <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
    <span className="sr-only">{markLabel[state]}</span>
  </span>;
}

function Row({ state, children, detail }: { state: MarkState; children: React.ReactNode; detail?: React.ReactNode }) {
  return <li className="flex items-start gap-3 border-t border-(--line) py-3 first:border-t-0 first:pt-0 last:pb-0">
    <Mark state={state} />
    <div className="min-w-0 flex-1"><div className="font-semibold break-words">{children}</div>{detail && <div className="mt-0.5 text-sm text-(--muted) break-words">{detail}</div>}</div>
  </li>;
}

const card = "rounded-lg border border-(--line) bg-(--surface-soft) p-4";
const heading = "m-0 text-base font-bold";
const list = "m-0 mt-3 list-none p-0";
const code = "rounded bg-(--surface) px-1.5 py-0.5 font-mono text-[0.85em] break-all";

export function LedgerReadinessView({ readiness, groups, ready, blocked, channels, bank }: LedgerReadinessViewProps) {
  const problems = readiness.schema?.problems ?? [];
  const title = ready ? "Donation ledger and Paystack are ready." : blocked && readiness.ready ? "A required environment variable is missing. Donors cannot start a payment until this is fixed." : "Donation ledger is not ready. Donors cannot start a payment until this is fixed.";
  return <div className={`my-5 grid gap-4 rounded-xl border border-l-8 border-(--line) bg-(--surface) p-4 shadow-sm min-[640px]:p-5 ${ready ? "border-l-green-600" : "border-l-red-600"}`} role={ready ? "status" : "alert"} data-testid="ledger-readiness">
    <p className="m-0 flex items-center gap-3 text-lg font-bold"><Mark state={ready ? "ok" : "bad"} />{title}</p>
    <div className="grid gap-4 min-[900px]:grid-cols-2">
      {groups.map((group) => <section key={group.id} className={`${card} ${group.id === "required" ? "min-[900px]:col-span-2" : ""}`} data-testid={`env-group-${group.id}`}>
        <h3 className={heading}>{group.title}</h3>
        <p className="m-0 mt-1 text-sm text-(--muted)">{group.description}</p>
        <ul className={list}>{group.items.map((entry) => <Row key={entry.name} state={entry.configured ? "ok" : group.id === "optional" ? "neutral" : "bad"}
          detail={[entry.value ?? (entry.configured ? "configured" : group.id === "optional" ? "not set" : "missing"), entry.note].filter(Boolean).join(" — ")}>
          <code className={code}>{entry.name}</code></Row>)}</ul>
      </section>)}
      <section className={`${card} min-[900px]:col-span-2`}>
        <h3 className={heading}>Ledger and Paystack checks</h3>
        <ul className={list}>
          <Row state={readiness.schema?.ok ? "ok" : "bad"} detail={readiness.schema === null ? "not checked (service credentials missing)" : readiness.schema.ok ? "present" : "problem found"}>Donation tables and columns</Row>
          <Row state={readiness.rpc?.ok ? "ok" : "bad"} detail={readiness.rpc === null ? "not checked" : readiness.rpc.ok ? "callable by the service role" : `not callable (${readiness.rpc.code ?? readiness.rpc.kind})`}><code className={code}>prepare_donation_intent</code> RPC</Row>
          <li data-testid="paystack-channels" className="border-t border-(--line) py-3 text-sm">
            <strong>Paystack channels sent:</strong> {["card", "apple_pay", "google_pay"].map((id) => `${id} ${channels.includes(id) ? "enabled" : "off"}`).join(", ")}. Bank options ({bank.length > 0 ? bank.join(", ") : "none"}) are grouped under one button. Wallets and bank options stay off until <code className={code}>PAYSTACK_ENABLED_CHANNELS</code> lists them (one-time gifts only).
          </li>
          <li className="border-t border-(--line) pt-3 text-sm"><strong>Payment confirmation address:</strong> we cannot check this automatically. In the Paystack dashboard, set the notification address to <code className={code}>/api/webhooks/paystack</code> on your site URL.</li>
        </ul>
      </section>
    </div>
    {problems.length > 0 && <section className={card}><h3 className={heading}>Database setup problems</h3><ul className={list}>{problems.map((problem) => <Row key={problem.table} state="bad" detail={`${problem.kind === "schema" ? "schema object missing" : problem.kind === "permission" ? "permission denied (check GRANT/RLS)" : problem.kind === "auth" ? "service key rejected" : "temporarily unreachable or unexpected error"} (${problem.code}${problem.target ? `, ${problem.target}` : ""})`}><code className={code}>{problem.table}</code></Row>)}</ul></section>}
    {readiness.pendingMigrations.length > 0 && <section className="rounded-lg border border-(--line) bg-(--gold-tint) p-4 text-sm">
      <h3 className={heading}>Pending migration{readiness.pendingMigrations.length === 1 ? "" : "s"}</h3>
      <ul className={list}>{readiness.pendingMigrations.map((name) => <li key={name} className="py-1"><code className={code}>supabase/migrations/{name}</code></li>)}</ul>
      <p className="m-0 mt-2">Apply in order in the Supabase SQL editor or with <code className={code}>supabase db push</code>.</p>
    </section>}
  </div>;
}
