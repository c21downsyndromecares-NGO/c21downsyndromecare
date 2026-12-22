import Link from "next/link";
import { Brand } from "@/components/Brand";
import { adminModules, roleCanAccess, type AdminRole } from "@/lib/admin-cms";
import { signOutAdmin } from "./actions";

export function AdminShell({ children, email, role }: { children: React.ReactNode; email: string; role: AdminRole }) {
  const modules = adminModules.filter((module) => roleCanAccess(role, module.readRoles));
  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <Brand />
      <p>Content management · {role}</p>
      <nav aria-label="Administration">
        <Link href="/admin">Dashboard</Link>
        {["owner", "admin", "editor", "reviewer"].includes(role) && <Link href="/admin/sections">Site sections</Link>}
        {modules.map((module) => <Link href={`/admin/${module.id}`} key={module.id}>{module.title}</Link>)}
      </nav>
      <Link href="/">← View website</Link>
      <p className="admin-user">{email}</p>
      <form action={signOutAdmin}><button type="submit" className="button button-outline">Sign out</button></form>
    </aside>
    <main className="admin-main">{children}</main>
  </div>;
}
