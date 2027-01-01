import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { eyebrow } from "@/lib/ui-classes";
import { AdminShell } from "../AdminShell";
import { BackToAdmin } from "../BackToAdmin";
import { IncidentsList } from "../IncidentsList";

export const metadata = { title: "Codebase incidents" };
export const dynamic = "force-dynamic";

export default async function AdminIncidentsPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  const service = createSupabaseAdminClient();
  const { data } = service
    ? await service.from("codebase_error_incidents")
        .select("id,route,message,source,digest,occurrence_count,first_seen_at,last_seen_at")
        .is("resolved_at", null).order("last_seen_at", { ascending: false }).limit(50)
    : { data: null };
  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <BackToAdmin />
    <p className={eyebrow}>Codebase incidents</p>
    <h1 className="mt-0">Unresolved errors</h1>
    <IncidentsList incidents={data ?? []} />
  </AdminShell>;
}
