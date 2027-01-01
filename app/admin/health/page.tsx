import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { AdminShell } from "../AdminShell";
import { BackToAdmin } from "../BackToAdmin";
import { SitewideHealth } from "../SitewideHealth";

export const metadata = { title: "Sitewide health" };
export const dynamic = "force-dynamic";

export default async function AdminHealthPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <BackToAdmin />
    <h1 className="mt-0">Sitewide health</h1>
    <SitewideHealth />
  </AdminShell>;
}
