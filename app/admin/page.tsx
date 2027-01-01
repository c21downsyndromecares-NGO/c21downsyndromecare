import Link from "next/link";
import { Brand } from "@/components/Brand";
import { buildAdminNav } from "@/lib/admin-nav";
import { getAdminAccessState } from "@/lib/admin-auth";
import { AdminShell } from "./AdminShell";
import { AdminLoginForm } from "./AdminLoginForm";
import { AdminMfaChallenge } from "./mfa/AdminMfaChallenge";
import { AdminPasskeySignIn } from "./mfa/AdminPasskeySignIn";
import { AdminMfaEnroll } from "./mfa/AdminMfaEnroll";
import { eyebrow } from "@/lib/ui-classes";
import { adminAreaTile, adminAreas, adminLogin } from "@/lib/admin-classes";
import { getCloudflareWebAnalytics } from "@/lib/cloudflare-analytics";
import { CloudflareAnalyticsPanel } from "@/components/admin/CloudflareAnalyticsPanel";
import { SitewideHealth } from "./SitewideHealth";
import type { WebAnalyticsSummary } from "@/lib/cloudflare-analytics-types";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { dismissCodebaseError } from "./error-actions";
import { NewsletterOutreach } from "./NewsletterOutreach";
import { getOutreachSummary } from "@/lib/newsletter-service.server";
import { getSiteUrl } from "@/lib/site-url";


export const metadata = { title: "Administration" };
export const dynamic = "force-dynamic";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  const access = await getAdminAccessState();
  if (access.status === "challenge" || access.status === "enroll") {
    const challenge = access.status === "challenge";
    return <main className={adminLogin}><Brand /><h1>{challenge ? "Two-step verification" : "Admin security setup"}</h1>
      {challenge ? <AdminMfaChallenge email={access.email} factors={access.factors} /> : <AdminMfaEnroll mode="setup" />}
    </main>;
  }
  if (access.status !== "ok") {
    const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    return <main className={adminLogin}><Brand /><h1>Administration</h1>{expired && <p role="status">You were signed out after a period of inactivity. Sign in again to continue where you left off.</p>}<p>{configured ? "Sign in with an authorised Chromosome 21 Down Syndrome Care Foundation administrator account to continue." : "Configure the Chromosome 21 Down Syndrome Care Foundation Supabase URL and anonymous key to enable administrator sign-in. No admin access is granted until the service is configured."}</p>{configured && <><AdminPasskeySignIn /><AdminLoginForm /></>}<Link href="/">Return to Chromosome 21 Down Syndrome Care Foundation</Link></main>;
  }
  const session = access.session;
  const areas = buildAdminNav(session.role).filter((group) => group.id !== "system");
  const newsletter = ["owner", "admin"].includes(session.role) ? await getOutreachSummary() : null;
  const analytics7d = await getCloudflareWebAnalytics("7d");
  const incidentsService = createSupabaseAdminClient();
  const { data: incidents } = incidentsService
    ? await incidentsService.from("codebase_error_incidents")
        .select("id,route,message,source,digest,occurrence_count,first_seen_at,last_seen_at")
        .is("resolved_at", null)
        .order("last_seen_at", { ascending: false })
        .limit(50)
    : { data: null };
  const emptyAnalytics30d: WebAnalyticsSummary = {
    configured: false,
    hostname: "c21downsyndromecare.vercel.app",
    range: "30d",
    totals: { pageviews: 0, visits: 0, avgVisitDurationSeconds: 0, bounceRate: 0 },
    series: [],
    topPages: [],
    referrers: [],
    devices: [],
    topCountries: [],
    vitals: { lcpMs: null, inpMs: null, cls: null },
  };

  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <SitewideHealth />
    {newsletter && <NewsletterOutreach summary={newsletter} siteUrl={getSiteUrl()} />}
    <section className="mt-6">
      <p className={eyebrow}>Codebase incidents</p>
      <h2 className="mt-1 text-xl font-semibold">Unresolved errors</h2>
      {incidents?.length ? <div className="mt-3 space-y-3">
        {incidents.map((incident) => <article key={incident.id} className="rounded-lg border border-slate-700 p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <strong>{incident.route}</strong>
              <p className="mt-1 text-sm text-slate-300">{incident.message}</p>
              <p className="mt-2 text-xs text-slate-400">{incident.source} · {incident.occurrence_count} occurrence(s) · last seen {new Date(incident.last_seen_at).toLocaleString()}</p>
            </div>
            <form action={dismissCodebaseError}>
              <input type="hidden" name="id" value={incident.id} />
              <button type="submit" className="rounded-md border border-slate-600 px-3 py-2 text-sm">Dismiss</button>
            </form>
          </div>
        </article>)}
      </div> : <p className="mt-3 text-sm text-slate-400">No unresolved codebase incidents.</p>}
    </section>
    <p className={eyebrow}>Chromosome 21 Down Syndrome Care Foundation administration</p>
    <h1>What would you like to do?</h1>
    <p>Pick a section. Changes are saved as drafts first, and nothing goes live until you press Publish.</p>
    <CloudflareAnalyticsPanel data7d={analytics7d} data30d={emptyAnalytics30d} />
    <div className={adminAreas}>
      {areas.map((area) => <Link className={adminAreaTile} href={area.href} key={area.id}><strong>{area.title}</strong><span>{area.description}</span></Link>)}
    </div>
  </AdminShell>;
}
