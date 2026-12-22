import Link from "next/link";
import { Brand } from "@/components/Brand";
import { buildAdminNav } from "@/lib/admin-nav";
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
  const groups = buildAdminNav(session.role);
  const canEditSections = groups.some((group) => group.items.some((item) => item.href === "/admin/sections"));
  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <p className="eyebrow">C21 administration</p>
    <h1>Content management</h1>
    <p>Signed in as {session.user.email}. Your verified role is <strong>{session.role}</strong>; database policies remain the final access control.</p>
    {canEditSections && <section className="admin-quick"><h2>Edit the website</h2><p>Open any public page, see exactly what visitors see today, edit it as a draft and publish with consent checks.</p><Link className="button button-primary" href="/admin/sections">Open site sections</Link></section>}
    {groups.map((group) => <section className="admin-group" key={group.title} aria-labelledby={`group-${group.title.replace(/\W+/g, "-")}`}>
      <h2 id={`group-${group.title.replace(/\W+/g, "-")}`}>{group.title}</h2>
      <div className="admin-grid">{group.items.map((item) => <Link className="admin-tile" href={item.href} key={item.href}>{item.label} <span aria-hidden="true">→</span></Link>)}</div>
    </section>)}
    <section className="admin-status"><h2>Database setup</h2><p>CMS features require migrations `202612220002` to `202612220005` to be applied to the correct C21 development project and the administrator role to be provisioned out of band. Revision history and restore need `202612220005`. No project connection was available to this workspace, so remote schema state is not verified.</p></section>
  </AdminShell>;
}
