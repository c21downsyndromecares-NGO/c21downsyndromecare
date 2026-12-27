import Link from "next/link";
import { Brand } from "@/components/Brand";
import { buildAdminNav } from "@/lib/admin-nav";
import { getAdminSession } from "@/lib/admin-auth";
import { getSiteHealth } from "@/lib/site-health";
import { AdminShell } from "./AdminShell";
import { AdminLoginForm } from "./AdminLoginForm";
import { eyebrow } from "@/lib/ui-classes";
import { adminAreaTile, adminAreas, adminLogin } from "@/lib/admin-classes";
import { getCloudflareWebAnalytics } from "@/lib/cloudflare-analytics";
import { CloudflareAnalyticsPanel } from "@/components/admin/CloudflareAnalyticsPanel";
import { HealthBanner } from "@/components/admin/HealthBanner";
import type { WebAnalyticsSummary } from "@/lib/cloudflare-analytics-types";


export const metadata = { title: "Administration" };
export const dynamic = "force-dynamic";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  const session = await getAdminSession();
  if (!session) {
    const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    return <main className={adminLogin}><Brand /><h1>Administration</h1>{expired && <p role="status">You were signed out after a period of inactivity. Sign in again to continue where you left off.</p>}<p>{configured ? "Sign in with an authorised C21 administrator account to continue." : "Configure the C21 Supabase URL and anonymous key to enable administrator sign-in. No admin access is granted until the service is configured."}</p>{configured && <AdminLoginForm />}<Link href="/">Return to C21</Link></main>;
  }
  
  const health = await getSiteHealth();
  const areas = buildAdminNav(session.role).filter((group) => group.id !== "system");
  const analytics7d = await getCloudflareWebAnalytics("7d");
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
    <HealthBanner health={health} />
    <p className={eyebrow}>C21 administration</p>
    <h1>What would you like to do?</h1>
    <p>Pick a section. Changes are saved as drafts first, and nothing goes live until you press Publish.</p>
    <CloudflareAnalyticsPanel data7d={analytics7d} data30d={emptyAnalytics30d} />
    <div className={adminAreas}>
      {areas.map((area) => <Link className={adminAreaTile} href={area.href} key={area.id}><strong>{area.title}</strong><span>{area.description}</span></Link>)}
    </div>
  </AdminShell>;
}
