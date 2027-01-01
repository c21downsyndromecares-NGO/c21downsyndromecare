import Link from "next/link";
import { Brand } from "@/components/Brand";
import { buildAdminNav, buildQuickTasks } from "@/lib/admin-nav";
import { getAdminAccessState } from "@/lib/admin-auth";
import { AdminShell } from "./AdminShell";
import { AdminDashboard } from "./AdminDashboard";
import { AdminLoginForm } from "./AdminLoginForm";
import { AdminMfaChallenge } from "./mfa/AdminMfaChallenge";
import { AdminPasskeySignIn } from "./mfa/AdminPasskeySignIn";
import { AdminMfaEnroll } from "./mfa/AdminMfaEnroll";
import { adminLogin } from "@/lib/admin-classes";
import { getCloudflareWebAnalytics } from "@/lib/cloudflare-analytics";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getOutreachSummary } from "@/lib/newsletter-service.server";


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
  const { count: incidentCount } = incidentsService
    ? await incidentsService.from("codebase_error_incidents").select("id", { count: "exact", head: true }).is("resolved_at", null)
    : { count: null };
  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <AdminDashboard areas={areas} tasks={buildQuickTasks(session.role)} newsletterActive={newsletter?.counts.active ?? null} analytics={analytics7d} incidentCount={incidentCount ?? 0} />
  </AdminShell>;
}
