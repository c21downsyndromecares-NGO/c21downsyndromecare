import type { AdminNavGroup } from "@/lib/admin-nav";
import type { WebAnalyticsSummary } from "@/lib/cloudflare-analytics-types";
import { adminCardGrid } from "@/lib/admin-classes";
import { eyebrow } from "@/lib/ui-classes";
import { AdminCard, pillNeutral, pillWarn } from "./AdminCard";
import { AdminAlertBanner, AdminLiveProvider, HealthCard } from "./AdminLive";

const areaIcons = { content: "pages", media: "media", people: "people", giving: "giving", system: "pages" } as const;

export function AdminDashboard({ areas, newsletterActive, analytics, incidentCount, healthEndpoint }: {
  areas: AdminNavGroup[]; newsletterActive: number | null; analytics: WebAnalyticsSummary; incidentCount: number; healthEndpoint?: string;
}) {
  const traffic = analytics.configured && !analytics.error
    ? `${analytics.totals.pageviews.toLocaleString("en-GB")} pageviews · ${analytics.totals.visits.toLocaleString("en-GB")} visits · 7d`
    : "Analytics not connected";
  return <AdminLiveProvider endpoint={healthEndpoint}>
    <AdminAlertBanner incidentCount={incidentCount} />
    <p className={eyebrow}>Chromosome 21 Down Syndrome Care Foundation administration</p>
    <h1 className="mt-0">What would you like to do?</h1>
    <p className="max-w-[640px]">Pick a section. Changes are saved as drafts first, and nothing goes live until you press Publish.</p>
    <ul className={adminCardGrid} data-testid="admin-card-grid">
      {areas.map((area) => <AdminCard key={area.id} href={area.href} title={area.title} icon={areaIcons[area.id]} description={area.description} />)}
      {newsletterActive !== null && <AdminCard href="/admin/newsletter" title="Newsletter & Email Outreach" icon="mail"
        badge={<span className={pillNeutral}>{newsletterActive.toLocaleString("en-GB")} active subscriber{newsletterActive === 1 ? "" : "s"}</span>}
        description="Send branded emails to subscribers or custom recipients and export reports." />}
      <AdminCard href="/admin/analytics" title="Site Traffic & Web Vitals" icon="traffic" badge={<span className={pillNeutral}>{traffic}</span>}
        description="Traffic graph, top pages, referrers, devices, countries and Core Web Vitals." />
      <HealthCard />
      <AdminCard href="/admin/incidents" title="Codebase Incidents" icon="incidents"
        badge={<span className={incidentCount > 0 ? pillWarn : pillNeutral} data-testid="incidents-card-count">{incidentCount} unresolved</span>}
        description="Errors captured from the live site that still need a fix or a dismissal." />
      <AdminCard href="/admin/security" title="Security / 2FA" icon="security"
        description="Manage the authenticator apps, fingerprints and passkeys that protect your account." />
    </ul>
  </AdminLiveProvider>;
}
