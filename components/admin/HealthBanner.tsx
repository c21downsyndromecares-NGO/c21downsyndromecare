"use client";

import type { SiteHealthStatus } from "@/lib/site-health";

export function HealthBanner({ health }: { health: SiteHealthStatus }) {
  if (health.overall === "healthy") {
    return (
      <div className="mb-4 inline-flex rounded-full border border-emerald-500/50 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300">
        ✓ System healthy
      </div>
    );
  }

  const errors = Object.entries(health.checks).filter(([, c]) => c.status === "error");
  const warnings = Object.entries(health.checks).filter(([, c]) => c.status === "warning");
  const hasErrors = errors.length > 0;

  return (
    <div
      className={`mb-4 rounded-lg border p-3 ${
        hasErrors
          ? "border-red-500/50 bg-red-500/10"
          : "border-amber-500/50 bg-amber-500/10"
      }`}
    >
      <div className="text-xs font-semibold uppercase tracking-wide mb-2">
        <span
          className={
            hasErrors
              ? "text-red-300"
              : "text-amber-300"
          }
        >
          {hasErrors ? "⚠ Issues detected" : "△ System degraded"}
        </span>
      </div>
      <ul className="space-y-1 text-xs">
        {[...errors, ...warnings].map(([key, check]) => (
          <li key={key} className={hasErrors && errors.some(([k]) => k === key) ? "text-red-200" : "text-amber-200"}>
            <span className="font-medium">{key.replace(/_/g, " ")}:</span> {check.message}
            {check.details && check.details.length > 0 && (
              <ul className="ml-4 mt-1 space-y-0.5 text-xs opacity-75">
                {check.details.map((d) => (
                  <li key={d}>— {d}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
