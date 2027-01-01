"use client";

import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";
import type { HealthCheckResult, HealthReport } from "@/lib/sitewide-health";
import { AdminCard, pillCritical, pillNeutral, pillOk, pillWarn } from "./AdminCard";
import { ago, HEALTH_POLL_MS, useHealthReport } from "./useHealthReport";

type Live = { report: HealthReport | null; now: number };
const LiveContext = createContext<Live>({ report: null, now: 0 });

// Runs the single background health poll for /admin and shares it with the alert banner and the health card.
export function AdminLiveProvider({ children, endpoint = "/api/admin/health", intervalMs = HEALTH_POLL_MS }: { children: ReactNode; endpoint?: string; intervalMs?: number }) {
  const { report, now } = useHealthReport(endpoint, intervalMs);
  return <LiveContext.Provider value={{ report, now }}>{children}</LiveContext.Provider>;
}

const attentionOf = (report: HealthReport | null): HealthCheckResult[] => (report?.checks ?? []).filter((check) => check.status !== "healthy");

// Renders nothing while everything is healthy and there are no unresolved incidents.
export function AdminAlertBanner({ incidentCount }: { incidentCount: number }) {
  const { report } = useContext(LiveContext);
  const attention = attentionOf(report);
  if (attention.length === 0 && incidentCount === 0) return null;
  const critical = report?.status === "critical" || (attention.length === 0 && incidentCount > 0);
  const names = attention.map((check) => check.label);
  const incidentText = `${incidentCount} unresolved codebase incident${incidentCount === 1 ? "" : "s"}`;
  const tone = critical ? "bg-red-700 text-white" : "bg-amber-300 text-slate-950";
  const action = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-4 text-sm font-bold no-underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--focus)";
  const actionTone = critical ? "bg-white text-slate-950" : "bg-slate-950 text-white";
  return <div role="alert" data-testid="admin-alert-banner" data-status={critical ? "critical" : "degraded"} className={`mb-5 flex flex-col gap-3 rounded-xl px-4 py-3 min-[700px]:flex-row min-[700px]:items-center min-[700px]:justify-between ${tone}`}>
    <div className="min-w-0 text-sm">
      <p className="m-0 text-base font-extrabold">{critical ? "Action required" : "Needs attention"}</p>
      <ul className="m-0 mt-1 list-disc pl-5">
        {attention.length > 0 && <li>{attention.length === 1 ? names[0] : names.join(", ")}: {attention.length === 1 ? attention[0].actionHint : `${attention.length} systems need attention`}</li>}
        {incidentCount > 0 && <li>{incidentText}</li>}
      </ul>
    </div>
    <div className="flex flex-wrap gap-2">
      {attention.length > 0 && <Link href="/admin/health" className={`${action} ${actionTone}`}>Inspect Health</Link>}
      {incidentCount > 0 && <Link href="/admin/incidents" className={`${action} ${actionTone}`}>View Incidents</Link>}
    </div>
  </div>;
}

export function HealthCard() {
  const { report, now } = useContext(LiveContext);
  const attention = attentionOf(report);
  const checkedAt = report ? Date.parse(report.checkedAt) : null;
  const badge = !report ? <span className={pillNeutral}>Checking systems…</span>
    : attention.length === 0 ? <span className={pillOk} data-testid="health-card-status">All {report.checks.length} systems healthy</span>
    : <span className={report.status === "critical" ? pillCritical : pillWarn} data-testid="health-card-status">{attention.length} issue{attention.length === 1 ? "" : "s"} need{attention.length === 1 ? "s" : ""} attention</span>;
  return <AdminCard testId="admin-card-health" href="/admin/health" title="Sitewide Health" icon="health" badge={badge}
    description="Live status of the database, payments, email, spam protection and public pages."
    meta={checkedAt ? `Last checked ${ago(checkedAt, now)}` : "Waiting for the first check…"} />;
}
