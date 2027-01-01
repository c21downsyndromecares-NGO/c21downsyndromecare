"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { HealthReport } from "@/lib/sitewide-health";

export const HEALTH_POLL_MS = 60_000;

export function ago(from: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - from) / 1000));
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  return `${Math.floor(seconds / 60)}m ago`;
}

// Polls the health endpoint only while the tab is visible and refreshes when it becomes visible again.
export function useHealthReport(endpoint: string, intervalMs: number) {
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

  return { report, loading, problem, now, refresh };
}
