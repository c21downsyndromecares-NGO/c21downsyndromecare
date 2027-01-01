import Link from "next/link";
import type { AdminNavGroup, AdminQuickTask } from "@/lib/admin-nav";
import type { WebAnalyticsSummary } from "@/lib/cloudflare-analytics-types";
import { adminCardGrid, adminTile } from "@/lib/admin-classes";
import { eyebrow } from "@/lib/ui-classes";
import { AdminCard, pillNeutral, pillWarn } from "./AdminCard";
import { AdminAlertBanner, AdminLiveProvider, HealthCard } from "./AdminLive";

const areaIcons = { content: "pages", media: "media", people: "people", giving: "giving", system: "pages" } as const;

export function AdminDashboard({ areas, tasks = [], newsletterActive, analytics, incidentCount, healthEndpoint }: {
  areas: AdminNavGroup[]; tasks?: AdminQuickTask[]; newsletterActive: number | null; analytics: WebAnalyticsSummary; incidentCount: number; healthEndpoint?: string;
}) {
  const traffic = analytics.configured && !analytics.error
    ? `${analytics.totals.pageviews.toLocaleString("en-GB")} pageviews · ${analytics.totals.visits.toLocaleString("en-GB")} visits · 7d`
    : "Analytics not connected";
  return <AdminLiveProvider endpoint={healthEndpoint}>
    <AdminAlertBanner incidentCount={incidentCount} />
    <p className={eyebrow}>Chromosome 21 Down Syndrome Care Foundation administration</p>
    <h1 className="mt-0">What would you like to do?</h1>
    <p className="max-w-[640px]">Pick a job or a topic. Changes are saved as drafts first, and nothing appears on the website until you press <strong>Publish</strong>.</p>
    {tasks.length > 0 && <section className="my-6" aria-labelledby="quick-tasks-title">
      <h2 id="quick-tasks-title" className="text-xl font-semibold">Everyday jobs</h2>
      <div className={adminCardGrid}>{tasks.map((task) => <Link className={`${adminTile} block`} href={task.href} key={task.href}><strong>{task.label}</strong><span>{task.hint}</span></Link>)}</div>
    </section>}
    <h2 className="text-xl font-semibold">Everything else, by topic</h2>
    <ul className={adminCardGrid} data-testid="admin-card-grid">
      {areas.map((area) => <AdminCard key={area.id} href={area.href} title={area.title} icon={areaIcons[area.id]} description={area.description} />)}
      {newsletterActive !== null && <AdminCard href="/admin/newsletter" title="Newsletter & Email Outreach" icon="mail"
        badge={<span className={pillNeutral}>{newsletterActive.toLocaleString("en-GB")} active subscriber{newsletterActive === 1 ? "" : "s"}</span>}
        description="Send branded emails to subscribers or custom recipients and export reports." />}
      <AdminCard href="/admin/analytics" title="Visitors & Page Speed" icon="traffic" badge={<span className={pillNeutral}>{traffic}</span>}
        description="How many people visit, which pages they read, where they come from, and how fast the site feels." />
      <HealthCard />
      <AdminCard href="/admin/incidents" title="Website Problems" icon="incidents"
        badge={<span className={incidentCount > 0 ? pillWarn : pillNeutral} data-testid="incidents-card-count">{incidentCount} unresolved</span>}
        description="Things that went wrong for visitors and still need someone to look at them." />
      <AdminCard href="/admin/security" title="Two-step Security" icon="security"
        description="Manage the phone apps, fingerprints and passkeys that keep your account safe." />
    </ul>
  </AdminLiveProvider>;
}
