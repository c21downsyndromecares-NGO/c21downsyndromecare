"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { HealthCheckResult, HealthReport, HealthStatus } from "@/lib/sitewide-health";

const POLL_MS = 60_000;

const badge: Record<HealthStatus, { text: string; bannerText: string; classes: string; icon: string }> = {
  healthy: { text: "Healthy", bannerText: "Healthy", classes: "bg-green-700 text-white", icon: "M5 13l4 4L19 7" },
  degraded: { text: "Degraded", bannerText: "Degraded", classes: "bg-amber-300 text-slate-950", icon: "M12 9v4m0 4h.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" },
  critical: { text: "Action Required", bannerText: "Critical", classes: "bg-red-700 text-white", icon: "M15 9l-6 6m0-6l6 6M8.3 2h7.4L22 8.3v7.4L15.7 22H8.3L2 15.7V8.3z" },
};

function Icon({ path, className = "size-4" }: { path: string; className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={`${className} shrink-0`}><path d={path} /></svg>;
}

function StatusBadge({ status }: { status: HealthStatus }) {
  const view = badge[status];
  return <span data-testid={`status-${status}`} className={`inline-flex min-h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold whitespace-nowrap ${view.classes}`}><Icon path={view.icon} className="size-3.5" />{view.text}</span>;
}

function ago(from: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - from) / 1000));
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  return `${Math.floor(seconds / 60)}m ago`;
}

const severity: Record<HealthStatus, number> = { critical: 0, degraded: 1, healthy: 2 };

function Banner({ report, attention }: { report: HealthReport | null; attention: HealthCheckResult[] }) {
  if (!report) return <p className="m-0 rounded-lg border border-(--line) bg-(--surface) px-4 py-3 text-sm text-(--muted)">Running checks…</p>;
  if (report.status === "healthy") {
    return <div data-testid="health-banner" data-status="healthy" className="flex items-center gap-3 rounded-lg border border-green-700 bg-(--surface) px-4 py-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-green-700 text-white"><Icon path={badge.healthy.icon} /></span>
      <p className="m-0 text-sm"><strong>Healthy.</strong> All {report.checks.length} systems are working.</p>
    </div>;
  }
  const critical = report.status === "critical";
  const view = badge[report.status];
  return <div data-testid="health-banner" data-status={report.status} className={`rounded-lg px-4 py-3 ${critical ? "bg-red-700 text-white" : "bg-amber-300 text-slate-950"}`}>
    <p className="m-0 flex items-center gap-2 text-base font-extrabold"><Icon path={view.icon} className="size-6" />{view.bannerText}: {attention.length} of {report.checks.length} systems need attention</p>
    <ul className="mt-1.5 mb-0 list-disc pl-10 text-sm">
      {attention.map((check) => <li key={check.id}><strong>{check.label}:</strong> {check.actionHint}</li>)}
    </ul>
  </div>;
}

export function SitewideHealth({ endpoint = "/api/admin/health", intervalMs = POLL_MS }: { endpoint?: string; intervalMs?: number }) {
  const [report, setReport] = useState<HealthReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const controller = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setLoading(true);
    try {
      const response = await fetch(endpoint, { cache: "no-store", signal: current.signal });
      if (response.status === 401) { setProblem("Your admin session has expired. Reload the page to sign in again."); return; }
      if (!response.ok) throw new Error("bad status");
      setReport(await response.json() as HealthReport);
      setProblem(null);
    } catch {
      if (!current.signal.aborted) setProblem("Couldn't refresh health checks. Showing the last result.");
    } finally {
      if (controller.current === current) { setLoading(false); setNow(Date.now()); }
    }
  }, [endpoint]);

  useEffect(() => {
    let poll: ReturnType<typeof setInterval> | undefined;
    const stop = () => { if (poll) clearInterval(poll); poll = undefined; };
    const start = () => { stop(); poll = setInterval(() => { void refresh(); }, intervalMs); };
    const onVisibility = () => {
      if (document.visibilityState === "visible") { void refresh(); start(); } else stop();
    };
    const first = setTimeout(onVisibility, 0);
    document.addEventListener("visibilitychange", onVisibility);
    return () => { clearTimeout(first); stop(); document.removeEventListener("visibilitychange", onVisibility); controller.current?.abort(); };
  }, [refresh, intervalMs]);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const checks = [...(report?.checks ?? [])].sort((a, b) => severity[a.status] - severity[b.status]);
  const attention = checks.filter((check) => check.status !== "healthy");
  const healthy = checks.filter((check) => check.status === "healthy");
  const checkedAt = report ? Date.parse(report.checkedAt) : null;

  return <section aria-labelledby="sitewide-health-title" data-testid="sitewide-health" className="mb-6 rounded-xl border border-(--line) bg-(--surface-soft) p-4 min-[768px]:p-5">
    <div className="flex flex-col gap-3 min-[768px]:flex-row min-[768px]:items-start min-[768px]:justify-between">
      <div>
        <h2 id="sitewide-health-title" className="m-0 text-xl font-bold">Sitewide Health</h2>
        <p className="m-0 mt-1 min-h-6 text-sm text-(--muted)">
          {checkedAt ? `Last checked ${ago(checkedAt, now)}` : "Waiting for the first check…"}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex min-h-7 items-center rounded-full border border-(--line) bg-(--surface) px-2.5 text-xs font-semibold">Auto-refresh: {Math.round(intervalMs / 1000)}s</span>
        <button type="button" onClick={() => { if (!loading) void refresh(); }} aria-disabled={loading} aria-busy={loading}
          className="inline-flex min-h-11 min-w-44 flex-1 items-center justify-center gap-2 rounded-md border border-(--line) bg-(--surface) px-4 text-sm font-bold aria-disabled:cursor-progress aria-disabled:opacity-80 min-[768px]:flex-none">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={`size-4 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`}><path d="M21 12a9 9 0 11-3-6.7M21 4v5h-5" /></svg>
          {loading ? "Refreshing…" : "Refresh now"}
        </button>
      </div>
    </div>

    <div aria-live="polite" aria-atomic="true" className="mt-4 min-h-24 min-[768px]:min-h-20">
      <Banner report={report} attention={attention} />
    </div>
    {problem && <p role="status" data-testid="health-problem" className="mt-3 mb-0 rounded-md border border-amber-500 px-3 py-2 text-sm font-semibold">{problem}</p>}

    {report ? <>
      {attention.length > 0 && <ul className="mt-4 mb-0 grid list-none gap-3 p-0 min-[1024px]:grid-cols-2">
        {attention.map((check) => <li key={check.id} data-testid={`check-${check.id}`} className={`rounded-lg border border-(--line) border-l-8 bg-(--surface) p-3 ${check.status === "critical" ? "border-l-red-700" : "border-l-amber-400"}`}>
          <div className="flex flex-wrap items-center justify-between gap-2"><strong>{check.label}</strong><StatusBadge status={check.status} /></div>
          <p className="m-0 mt-2 text-sm">{check.summary}</p>
          <p className="m-0 mt-1 text-sm font-semibold">Next step: <span className="font-normal">{check.actionHint}</span></p>
          <p className="m-0 mt-1 text-xs text-(--muted)">Responded in {check.latencyMs} ms</p>
        </li>)}
      </ul>}
      <ul className="mt-4 mb-0 grid list-none gap-2 p-0 min-[768px]:grid-cols-2 min-[1024px]:grid-cols-3">
        {healthy.map((check) => <li key={check.id} data-testid={`check-${check.id}`} className="flex items-center justify-between gap-2 rounded-md border border-(--line) bg-(--surface) px-3 py-2">
          <span className="min-w-0"><span className="block truncate text-sm font-semibold">{check.label}</span><span className="text-xs text-(--muted)">{check.latencyMs} ms</span></span>
          <StatusBadge status="healthy" />
        </li>)}
      </ul>
    </> : <div aria-hidden="true" className="mt-4 grid gap-2 min-[768px]:grid-cols-2 min-[1024px]:grid-cols-3">
      {Array.from({ length: 6 }, (_, index) => <div key={index} className="h-14 animate-pulse rounded-md border border-(--line) bg-(--surface) motion-reduce:animate-none" />)}
    </div>}
  </section>;
}
