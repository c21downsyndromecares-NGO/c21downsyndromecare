import { notFound } from "next/navigation";
import { buildAdminNav } from "@/lib/admin-nav";
import { AdminShell } from "../../AdminShell";
import { AdminDashboard } from "../../AdminDashboard";

export const metadata = { title: "Admin dashboard check", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Static fixture for the Playwright suite: ?health=healthy|degraded|critical and ?incidents=N. 404 unless E2E_ADMIN_FIXTURE=1.
export default async function AdminDashboardCheck({ searchParams }: { searchParams: Promise<{ health?: string; incidents?: string }> }) {
  const { health, incidents } = await searchParams;
  if (process.env.E2E_ADMIN_FIXTURE !== "1") notFound();
  const state = health === "degraded" || health === "critical" ? health : "healthy";
  const areas = buildAdminNav("owner").filter((group) => group.id !== "system");
  return <AdminShell email="fixture@example.invalid" role="owner" idleGuard={false}>
    <AdminDashboard areas={areas} newsletterActive={142} incidentCount={Math.max(0, Number(incidents) || 0)} healthEndpoint={`/admin/layout-check/health?state=${state}`}
      analytics={{ configured: true, hostname: "example.invalid", range: "7d", totals: { pageviews: 326, visits: 194, avgVisitDurationSeconds: 75, bounceRate: 40 }, series: [], topPages: [], referrers: [], devices: [], topCountries: [], vitals: { lcpMs: null, inpMs: null, cls: null } }} />
  </AdminShell>;
}
