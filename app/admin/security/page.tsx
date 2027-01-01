import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { toAdminFactors } from "@/lib/admin-mfa";
import { AdminShell } from "../AdminShell";
import { AdminBreadcrumb } from "../AdminBreadcrumb";
import { AdminFactorManager } from "../mfa/AdminFactorManager";
import { AdminPasskeyRegister } from "../mfa/AdminPasskeyRegister";
import { AdminMfaEnroll } from "../mfa/AdminMfaEnroll";

export const metadata = { title: "Account security" };
export const dynamic = "force-dynamic";

export default async function AdminSecurityPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  const { data } = await session.supabase.auth.mfa.listFactors();
  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <AdminBreadcrumb trail={[{ href: "/admin/area/system", label: "Site Health & Security" }]} />
    <h1>Two-step security</h1>
    <p>Manage the phone apps, fingerprints and passkeys that keep your administrator account safe. Changes here only affect how you sign in, not what visitors see on the website.</p>
    <div className="mt-6 grid max-w-[720px] gap-6">
      <AdminFactorManager factors={toAdminFactors(data?.all)} />
      <AdminPasskeyRegister />
      <AdminMfaEnroll mode="add" />
    </div>
  </AdminShell>;
}
