import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { toAdminFactors } from "@/lib/admin-mfa";
import { AdminShell } from "../AdminShell";
import { AdminFactorManager } from "../mfa/AdminFactorManager";
import { AdminPasskeyRegister } from "../mfa/AdminPasskeyRegister";
import { AdminMfaEnroll } from "../mfa/AdminMfaEnroll";
import { eyebrow } from "@/lib/ui-classes";

export const metadata = { title: "Account security" };
export const dynamic = "force-dynamic";

export default async function AdminSecurityPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  const { data } = await session.supabase.auth.mfa.listFactors();
  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <p className={eyebrow}>Account security</p>
    <h1>Two-step verification</h1>
    <p>Manage the authenticator apps, fingerprints and passkeys that protect this administrator account.</p>
    <div className="mt-6 grid max-w-[720px] gap-6">
      <AdminFactorManager factors={toAdminFactors(data?.all)} />
      <AdminPasskeyRegister />
      <AdminMfaEnroll mode="add" />
    </div>
  </AdminShell>;
}
