import { buildAdminNav } from "@/lib/admin-nav";
import type { AdminRole } from "@/lib/admin-cms";
import { AdminNav } from "./AdminNav";
import { adminMain, adminShell } from "@/lib/admin-classes";

export function AdminShell({ children, email, role }: { children: React.ReactNode; email: string; role: AdminRole }) {
  return <div className={adminShell}>
    <AdminNav groups={buildAdminNav(role)} email={email} role={role} />
    <main className={adminMain} id="admin-main">{children}</main>
  </div>;
}
