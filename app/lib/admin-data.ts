import "server-only";
import { getAdminSession } from "@/lib/admin-auth";
import { getAdminModule, roleCanAccess } from "@/lib/admin-cms";

export type AdminRowsResult =
  | { ok: true; rows: Record<string, unknown>[]; count: number; role: string; current?: Record<string, unknown> }
  | { ok: false; reason: "missing" | "forbidden" | "unavailable" };

export async function listAdminRows(moduleId: string, search: string, page: number, editId?: string): Promise<AdminRowsResult> {
  const cmsModule = getAdminModule(moduleId);
  if (!cmsModule) return { ok: false, reason: "missing" };
  const session = await getAdminSession();
  if (!session) return { ok: false, reason: "unavailable" };
  if (!roleCanAccess(session.role, cmsModule.readRoles)) return { ok: false, reason: "forbidden" };

  const from = (page - 1) * 20;
  let query = session.supabase.from(cmsModule.table).select(cmsModule.columns.join(","), { count: "exact" });
  const term = search.trim().slice(0, 80);
  if (cmsModule.searchColumn && /^[\p{L}\p{N} @._-]*$/u.test(term) && term.length > 0) {
    query = query.ilike(cmsModule.searchColumn, `%${term}%`);
  }
  const ordered = cmsModule.orderColumn
    ? query.order(cmsModule.orderColumn, { ascending: true }).order("created_at", { ascending: true })
    : query.order("created_at", { ascending: false });
  const { data, error, count } = await ordered.range(from, from + 19);
  if (error) return { ok: false, reason: "unavailable" };

  let current: Record<string, unknown> | undefined;
  if (editId && cmsModule.fields) {
    const { data: selected, error: selectedError } = await session.supabase.from(cmsModule.table)
      .select(cmsModule.columns.join(",")).eq("id", editId).maybeSingle();
    if (selectedError) return { ok: false, reason: "unavailable" };
    if (selected) current = selected as unknown as Record<string, unknown>;
  }
  return { ok: true, rows: (data ?? []) as unknown as Record<string, unknown>[], count: count ?? 0, role: session.role, current };
}
