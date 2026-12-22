import "server-only";
import { createSupabaseAdminConsoleClient } from "@/lib/supabase/server";
import type { AdminRole } from "@/lib/admin-cms";

export async function getAdminSession() {
  const supabase = await createSupabaseAdminConsoleClient();
  if (!supabase) return null;
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return null;
  const { data: adminRole, error: roleError } = await supabase
    .from("admin_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (roleError || !adminRole) return null;
  return { supabase, user, role: adminRole.role as AdminRole };
}
