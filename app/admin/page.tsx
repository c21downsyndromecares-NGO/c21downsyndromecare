import { redirect } from "next/navigation";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { adminSections } from "@/lib/content";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AdminLoginForm } from "./AdminLoginForm";
import { signOutAdmin } from "./actions";

export const metadata = { title: "Administration" };
export default async function AdminPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <main className="admin-login"><Brand /><h1>Administration</h1><p>Configure the C21 Supabase URL and anonymous key to enable administrator sign-in. No admin access is granted until the service is configured.</p><Link href="/">Return to C21</Link></main>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <main className="admin-login"><Brand /><h1>Administration</h1><p>Sign in with an authorised C21 administrator account to continue.</p><AdminLoginForm /><Link href="/">Return to C21</Link></main>;
  const { data: role, error } = await supabase.from("admin_roles").select("role").eq("user_id", user.id).maybeSingle();
  if (error || !role) redirect("/");
  return <div className="admin-shell"><aside className="admin-sidebar"><Brand /><p>Content management</p><nav aria-label="Administration">{adminSections.map((item) => <a href={`#${item.toLowerCase().replaceAll(" ", "-")}`} key={item}>{item}</a>)}</nav><Link href="/">← View website</Link><form action={signOutAdmin}><button type="submit" className="button button-outline">Sign out</button></form></aside><main className="admin-main"><p className="eyebrow">C21 administration</p><h1>Content management</h1><p>Signed in as {user.email}. Changes require authorised roles and are recorded in the audit log.</p><section className="admin-status"><h2>CMS setup status</h2><p>The admin workspace is protected by Supabase authentication and the admin_roles table. CRUD workflows, media uploads and review/publish actions require owner-approved CMS configuration and are not enabled yet.</p></section><div className="admin-grid">{adminSections.map((item) => <article className="info-card" id={item.toLowerCase().replaceAll(" ", "-")} key={item}><h2>{item}</h2><p>Configuration required</p></article>)}</div></main></div>;
}
