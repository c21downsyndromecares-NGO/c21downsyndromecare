import { buildAdminNav } from "@/lib/admin-nav";
import type { AdminRole } from "@/lib/admin-cms";
import { AdminNav } from "./AdminNav";

export function AdminShell({ children, email, role }: { children: React.ReactNode; email: string; role: AdminRole }) {
  return <div className="admin-shell">
    <AdminNav groups={buildAdminNav(role)} email={email} role={role} />
    <main className="admin-main" id="admin-main">{children}</main>
  </div>;
}
