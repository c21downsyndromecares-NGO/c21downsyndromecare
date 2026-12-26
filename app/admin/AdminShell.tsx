import { buildAdminNav } from "@/lib/admin-nav";
import type { AdminRole } from "@/lib/admin-cms";
import { Suspense } from "react";
import { AdminIdleGuard } from "./AdminIdleGuard";
import { AdminNav } from "./AdminNav";
import { AdminFormErrorHandler } from "./AdminFormErrorHandler";
import { adminMain, adminShell } from "@/lib/admin-classes";

export function AdminShell({ children, email, role, idleGuard = true }: { children: React.ReactNode; email: string; role: AdminRole; idleGuard?: boolean }) {
  return <div className={adminShell}>
    <AdminNav groups={buildAdminNav(role)} email={email} role={role} />
    {idleGuard && <Suspense fallback={null}><AdminIdleGuard /></Suspense>}
    <AdminFormErrorHandler>
      <main className={adminMain} id="admin-main">{children}</main>
    </AdminFormErrorHandler>
  </div>;
}
