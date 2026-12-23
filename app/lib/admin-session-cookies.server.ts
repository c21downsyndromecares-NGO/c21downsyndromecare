import "server-only";
import { cookies } from "next/headers";
import { ADMIN_ACTIVITY_COOKIE, ADMIN_RESUME_COOKIE, ADMIN_RESUME_WINDOW_MS, encodeResume, safeAdminPath } from "@/lib/admin-session-policy";

const base = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

export async function markAdminActivity(path?: unknown): Promise<void> {
  const store = await cookies();
  const now = Date.now();
  store.set(ADMIN_ACTIVITY_COOKIE, String(now), { ...base, maxAge: ADMIN_RESUME_WINDOW_MS / 1000 });
  const safe = safeAdminPath(path);
  if (safe) store.set(ADMIN_RESUME_COOKIE, encodeResume(safe, now), { ...base, maxAge: ADMIN_RESUME_WINDOW_MS / 1000 });
}

export async function clearAdminActivity(keepResume: boolean): Promise<void> {
  const store = await cookies();
  store.delete(ADMIN_ACTIVITY_COOKIE);
  if (!keepResume) store.delete(ADMIN_RESUME_COOKIE);
}

export async function readAdminCookies() {
  const store = await cookies();
  return { activity: store.get(ADMIN_ACTIVITY_COOKIE)?.value, resume: store.get(ADMIN_RESUME_COOKIE)?.value };
}
