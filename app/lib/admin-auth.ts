import "server-only";
import { createSupabaseAdminConsoleClient } from "@/lib/supabase/server";
import { readAdminCookies } from "@/lib/admin-session-cookies.server";
import { isActivityFresh } from "@/lib/admin-session-policy";
import { readAmrFromAccessToken, resolveAdminAccess, toAdminFactors, type AdminAccessState } from "@/lib/admin-mfa";
import type { AdminRole } from "@/lib/admin-cms";

type Client = NonNullable<Awaited<ReturnType<typeof createSupabaseAdminConsoleClient>>>;
export type AdminSession = { supabase: Client; user: { id: string; email?: string | null }; role: AdminRole };

// Full access state (signed out, MFA challenge, MFA enrolment required, or verified at aal2). Only /admin UI should branch on it.
export async function getAdminAccessState(): Promise<AdminAccessState<AdminSession>> {
  // An idle admin must sign in again even though the Supabase session cookie may still be valid.
  const activityFresh = isActivityFresh((await readAdminCookies()).activity);
  const supabase = await createSupabaseAdminConsoleClient();
  if (!supabase) return { status: "signed-out" };
  return resolveAdminAccess<AdminSession>({
    activityFresh,
    getUser: async () => { const { data, error } = await supabase.auth.getUser(); return error ? null : data.user; },
    getRole: async (userId) => {
      const { data, error } = await supabase.from("admin_roles").select("role").eq("user_id", userId).maybeSingle();
      return error || !data ? null : String(data.role);
    },
    getLevels: async () => { const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel(); return error ? null : data; },
    getAmr: async () => { const { data } = await supabase.auth.getSession(); return readAmrFromAccessToken(data.session?.access_token); },
    listFactors: async () => { const { data } = await supabase.auth.mfa.listFactors(); return toAdminFactors(data?.all); },
    buildSession: (user, role) => ({ supabase, user, role: role as AdminRole }),
  });
}

// Used by every admin page, Server Action and /api/admin route: returns a session only when the admin is at aal2 or signed in with a passkey.
export async function getAdminSession(): Promise<AdminSession | null> {
  const state = await getAdminAccessState();
  return state.status === "ok" ? state.session : null;
}
