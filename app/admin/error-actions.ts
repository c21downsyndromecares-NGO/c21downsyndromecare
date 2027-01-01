"use server";

import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export async function dismissCodebaseError(formData: FormData): Promise<void> {
  const session = await getAdminSession();
  if (!session) return;
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;
  const service = createSupabaseAdminClient();
  if (!service) return;
  await service.from("codebase_error_incidents").update({
    resolved_at: new Date().toISOString(),
    resolved_by: session.user.id,
  }).eq("id", id);
  revalidatePath("/admin");
  revalidatePath("/admin/incidents");
}
