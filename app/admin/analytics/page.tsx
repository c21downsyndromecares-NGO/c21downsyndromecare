import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { getCloudflareWebAnalytics } from "@/lib/cloudflare-analytics";
import { CloudflareAnalyticsPanel } from "@/components/admin/CloudflareAnalyticsPanel";
import type { WebAnalyticsSummary } from "@/lib/cloudflare-analytics-types";
import { AdminShell } from "../AdminShell";
import { BackToAdmin } from "../BackToAdmin";

export const metadata = { title: "Site traffic & web vitals" };
export const dynamic = "force-dynamic";

// The 30-day range is fetched on demand by the panel.
const emptyAnalytics30d = (hostname: string): WebAnalyticsSummary => ({
  configured: false, hostname, range: "30d",
  totals: { pageviews: 0, visits: 0, avgVisitDurationSeconds: 0, bounceRate: 0 },
  series: [], topPages: [], referrers: [], devices: [], topCountries: [], vitals: { lcpMs: null, inpMs: null, cls: null },
});

export default async function AdminAnalyticsPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  const analytics7d = await getCloudflareWebAnalytics("7d");
  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <BackToAdmin />
    <h1 className="mt-0">Site traffic &amp; web vitals</h1>
    <CloudflareAnalyticsPanel data7d={analytics7d} data30d={emptyAnalytics30d(analytics7d.hostname)} />
  </AdminShell>;
}
