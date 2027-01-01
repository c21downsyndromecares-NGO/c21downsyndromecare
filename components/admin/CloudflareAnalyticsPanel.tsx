"use client";

import { useState } from "react";
import type {
  BreakdownItem,
  DailyPoint,
  WebAnalyticsSummary,
} from "@/lib/cloudflare-analytics-types";


function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs}s`;
}

function formatShortDate(isoDate: string): string {
  if (!isoDate) return "";
  const d = new Date(`${isoDate}T00:00:00Z`);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function countryCodeToFlag(code?: string | null): string {
  if (!code || code.length !== 2) return "";
  const codeUpper = code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(codeUpper)) return "";
  return String.fromCodePoint(
    127397 + codeUpper.charCodeAt(0),
    127397 + codeUpper.charCodeAt(1)
  );
}

export function CloudflareAnalyticsPanel({
  data7d,
  data30d,
}: {
  data7d: WebAnalyticsSummary;
  data30d: WebAnalyticsSummary;
}) {
  const [range, setRange] = useState<"7d" | "30d">("7d");
  const [showPageviews, setShowPageviews] = useState(true);
  const [showVisits, setShowVisits] = useState(true);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [data7dCurrent, setData7dCurrent] = useState(data7d);
  const [data30dCurrent, setData30dCurrent] = useState(data30d);

  const handleRangeChange = async (newRange: "7d" | "30d") => {
    setRange(newRange);
    setActiveIndex(null);

    const currentData = newRange === "30d" ? data30dCurrent : data7dCurrent;
    if (currentData.configured) return;

    try {
      const res = await fetch(`/api/admin/analytics?range=${newRange}`);
      if (!res.ok) throw new Error("Failed to fetch analytics");
      const data = await res.json();
      if (newRange === "30d") {
        setData30dCurrent(data);
      } else {
        setData7dCurrent(data);
      }
    } catch (err) {
      console.error("Error fetching analytics:", err);
    }
  };

  const data = range === "30d" ? data30dCurrent : data7dCurrent;

  if (!data.configured) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 text-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Visitor statistics
            </p>
            <h2 className="mt-1 text-lg font-semibold text-white">
              Visitor numbers &amp; page speed are not connected yet
            </h2>
          </div>
          <a
            href="https://dash.cloudflare.com/?to=/:account/web-analytics"
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            Open Cloudflare ↗
          </a>
        </div>
        <p className="mt-2 text-sm text-slate-400">
          Add <code className="text-amber-300">NEXT_PUBLIC_CLOUDFLARE_BEACON_TOKEN</code>,{" "}
          <code className="text-amber-300">CLOUDFLARE_ACCOUNT_TAG</code>, and{" "}
          <code className="text-amber-300">CLOUDFLARE_ANALYTICS_API_TOKEN</code> in Vercel to
          display live traffic graphs here.
        </p>
      </section>
    );
  }

  const points = data.series.length
    ? data.series
    : [{ date: new Date().toISOString().slice(0, 10), pageviews: 0, visits: 0 }];

  const width = 760;
  const height = 220;
  const padX = 24;
  const padY = 20;
  const maxVal = Math.max(
    10,
    ...points.map((p: DailyPoint) =>
      Math.max(showPageviews ? p.pageviews : 0, showVisits ? p.visits : 0)
    )
  );

  const getX = (i: number) =>
    points.length === 1
      ? width / 2
      : padX + (i / (points.length - 1)) * (width - padX * 2);
  const getY = (val: number) =>
    height - padY - (val / maxVal) * (height - padY * 2);

  const buildPath = (key: "pageviews" | "visits") =>
    points
      .map((p: DailyPoint, i: number) => `${i === 0 ? "M" : "L"} ${getX(i).toFixed(1)} ${getY(p[key]).toFixed(1)}`)
      .join(" ");

  const buildArea = (key: "pageviews" | "visits") => {
    const line = buildPath(key);
    const lastX = getX(points.length - 1).toFixed(1);
    const firstX = getX(0).toFixed(1);
    const baseY = (height - padY).toFixed(1);
    return `${line} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  };

  const hovered = activeIndex !== null ? points[activeIndex] : points[points.length - 1];

  const lcpSec = data.vitals.lcpMs != null ? (data.vitals.lcpMs / 1000).toFixed(2) : "—";
  const inpMs = data.vitals.inpMs != null ? Math.round(data.vitals.inpMs) : "—";
  const clsVal = data.vitals.cls != null ? data.vitals.cls.toFixed(2) : "—";

  const breakdowns = [
    { title: "Top Pages / Paths", items: data.topPages },
    { title: "Where visitors came from", items: data.referrers },
    { title: "Devices", items: data.devices },
    { title: "Top Countries", items: data.topCountries },
  ];

  return (
    <section className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6 text-slate-100">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <span className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1 text-xs font-medium text-slate-200">
            {data.hostname}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
            {(["7d", "30d"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => handleRangeChange(r)}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  range === r
                    ? "bg-sky-500 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Last {r === "7d" ? "7 days" : "30 days"}
              </button>
            ))}
          </div>
          <a
            href="https://dash.cloudflare.com/?to=/:account/web-analytics"
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            Cloudflare ↗
          </a>
        </div>
      </div>

      {data.error && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          {data.error}
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
          <p className="text-xs text-slate-400">Pages viewed</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {data.totals.pageviews.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
          <p className="text-xs text-slate-400">Visits</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {data.totals.visits.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
          <p className="text-xs text-slate-400">Avg. Visit Duration</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {formatDuration(data.totals.avgVisitDurationSeconds)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
          <p className="text-xs text-slate-400">Left after one page</p>
          <p className="mt-1 text-2xl font-bold text-white">{data.totals.bounceRate}%</p>
        </div>
      </div>

      {/* Interactive Traffic Graph */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Traffic Graph</h3>
            {hovered && (
              <p className="text-xs text-slate-400">
                {formatShortDate(hovered.date)}:{" "}
                <span className="font-semibold text-sky-400">
                  {hovered.pageviews.toLocaleString()} Pageviews
                </span>{" "}
                ·{" "}
                <span className="font-semibold text-teal-400">
                  {hovered.visits.toLocaleString()} Visits
                </span>
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => setShowPageviews((v) => !v)}
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 ${
                showPageviews
                  ? "border-sky-500/50 bg-sky-500/15 text-sky-300"
                  : "border-slate-700 text-slate-400"
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              Pageviews
            </button>
            <button
              type="button"
              onClick={() => setShowVisits((v) => !v)}
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 ${
                showVisits
                  ? "border-teal-500/50 bg-teal-500/15 text-teal-300"
                  : "border-slate-700 text-slate-400"
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-teal-400" />
              Visits
            </button>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-52 w-full overflow-visible"
          role="img"
          aria-label="Pageviews and Visits traffic chart"
        >
          <defs>
            <linearGradient id="cfPageviewsGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="cfVisitsGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75, 1].map((step: number) => {
            const y = getY(maxVal * step);
            return (
              <line
                key={step}
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#1e293b"
                strokeDasharray="3 3"
              />
            );
          })}

          {showPageviews && (
            <>
              <path d={buildArea("pageviews")} fill="url(#cfPageviewsGrad)" />
              <path
                d={buildPath("pageviews")}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.5"
              />
            </>
          )}

          {showVisits && (
            <>
              <path d={buildArea("visits")} fill="url(#cfVisitsGrad)" />
              <path
                d={buildPath("visits")}
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="2.5"
              />
            </>
          )}

          {points.map((pt: DailyPoint, i: number) => {
            const cx = getX(i);
            const isSelected = activeIndex === i;
            return (
              <g
                key={pt.date || i}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => setActiveIndex(i)}
              >
                <rect
                  x={cx - 12}
                  y={0}
                  width={24}
                  height={height}
                  fill="transparent"
                />
                {showPageviews && (
                  <circle
                    cx={cx}
                    cy={getY(pt.pageviews)}
                    r={isSelected ? 5 : 3}
                    fill="#38bdf8"
                  />
                )}
                {showVisits && (
                  <circle
                    cx={cx}
                    cy={getY(pt.visits)}
                    r={isSelected ? 5 : 3}
                    fill="#2dd4bf"
                  />
                )}
              </g>
            );
          })}
        </svg>

        <div className="mt-1 flex justify-between text-[11px] text-slate-400">
          <span>{formatShortDate(points[0]?.date)}</span>
          <span>{formatShortDate(points[Math.floor(points.length / 2)]?.date)}</span>
          <span>{formatShortDate(points[points.length - 1]?.date)}</span>
        </div>
      </div>

      {/* 4 Breakdown Columns */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {breakdowns.map((group: { title: string; items: BreakdownItem[] }) => (
          <div
            key={group.title}
            className="rounded-xl border border-slate-800 bg-slate-950/70 p-4"
          >
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-300">
              {group.title}
            </h4>
            {group.items.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No data in range yet</p>
            ) : (
              <ul className="mt-3 space-y-2.5 text-xs">
                {group.items.map((item: BreakdownItem) => {
                  const flag = group.title === "Top Countries" ? countryCodeToFlag(item.label) : "";
                  return (
                    <li key={item.label} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-slate-200" title={item.label}>
                          {item.label}{flag && <span className="ml-1">{flag}</span>}
                        </span>
                        <span className="shrink-0 text-slate-400">
                          {item.count.toLocaleString()} ({item.percent}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-sky-400"
                          style={{ width: `${Math.min(100, Math.max(4, item.percent))}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}
      </div>

      {/* Core Web Vitals Bar */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-300">
          Page speed &amp; mobile experience
        </h4>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
            <div className="flex justify-between">
              <span className="font-medium text-slate-300">How quickly pages appear</span>
              <span className="font-semibold text-emerald-400">{lcpSec}s</span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-emerald-500/80" />
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
            <div className="flex justify-between">
              <span className="font-medium text-slate-300">How fast taps and clicks respond</span>
              <span className="font-semibold text-emerald-400">{inpMs}ms</span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-emerald-500/80" />
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
            <div className="flex justify-between">
              <span className="font-medium text-slate-300">Steadiness (nothing jumps around)</span>
              <span className="font-semibold text-emerald-400">{clsVal}</span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-emerald-500/80" />
          </div>
        </div>
      </div>
    </section>
  );
}
