import Link from "next/link";
import { Brand } from "@/components/Brand";
import { adminModules } from "@/lib/admin-cms";
import { getAdminSession } from "@/lib/admin-auth";
import { AdminShell } from "./AdminShell";
import { AdminLoginForm } from "./AdminLoginForm";

export const metadata = { title: "Administration" };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await getAdminSession();
  if (!session) {
    const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    return <main className="admin-login"><Brand /><h1>Administration</h1><p>{configured ? "Sign in with an authorised C21 administrator account to continue." : "Configure the C21 Supabase URL and anonymous key to enable administrator sign-in. No admin access is granted until the service is configured."}</p>{configured && <AdminLoginForm />}<Link href="/">Return to C21</Link></main>;
  }
  const modules = adminModules.filter((module) => module.readRoles.includes(session.role));
  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <p className="eyebrow">C21 administration</p>
    <h1>Content management</h1>
    <p>Signed in as {session.user.email}. Your verified role is <strong>{session.role}</strong>; database policies remain the final access control.</p>
    <section className="admin-status"><h2>Database setup</h2><p>CMS features require migrations `202612220002_c21_cms_media_settings.sql` and `202612220003_c21_media_templates_cancellation.sql` to be applied to the correct C21 development project and the administrator role to be provisioned out of band. No project connection was available to this workspace, so remote schema state is not verified.</p></section>
    <div className="admin-grid">{modules.map((module) => <article className="info-card" key={module.id}><h2>{module.title}</h2><p>Role-controlled records and workflow</p><Link className="text-link" href={`/admin/${module.id}`}>Open {module.title.toLowerCase()} <span aria-hidden="true">→</span></Link></article>)}</div>
  </AdminShell>;
}
