import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { buildAdminNav } from "@/lib/admin-nav";
import { AdminShell } from "../../AdminShell";
import { eyebrow } from "@/lib/ui-classes";
import { adminGrid, adminStatus, adminTile } from "@/lib/admin-classes";

export const dynamic = "force-dynamic";

export default async function AdminAreaPage({ params }: { params: Promise<{ area: string }> }) {
  const { area: id } = await params;
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  const area = buildAdminNav(session.role).find((group) => group.id === id);
  if (!area) notFound();
  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <p className={eyebrow}><Link href="/admin">Dashboard</Link></p>
    <h1>{area.title}</h1>
    <p>{area.description}</p>
    {area.items.length > 0 && <section aria-labelledby="area-pages"><h2 id="area-pages">Choose a page to edit</h2>
      <div className={adminGrid}>{area.items.map((item) => <Link className={adminTile} href={item.href} key={item.href}>{item.label} <span aria-hidden="true">→</span></Link>)}</div></section>}
    {area.records.length > 0 && <section aria-labelledby="area-records"><h2 id="area-records">{area.id === "content" ? "Manage records" : "Open"}</h2>
      <div className={adminGrid}>{area.records.map((item) => <Link className={adminTile} href={item.href} key={item.href}>{item.label} <span aria-hidden="true">→</span></Link>)}</div></section>}
    {area.id === "system" && <details className={adminStatus}><summary>Database setup (administrators only)</summary>
      <p>The newer editing features need the latest database updates to be applied to the Chromosome 21 Down Syndrome Care Foundation project, and the administrator role to be set up by a project owner. Revision history and restore depend on the same updates. This workspace cannot confirm the live database state.</p>
      <p>If a page shows “could not be loaded”, ask your administrator to check this.</p></details>}
  </AdminShell>;
}
