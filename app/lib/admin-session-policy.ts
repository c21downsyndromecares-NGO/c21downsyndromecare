export const ADMIN_IDLE_LIMIT_MS = 30 * 60_000;
export const ADMIN_IDLE_WARNING_MS = 2 * 60_000;
export const ADMIN_RESUME_WINDOW_MS = 12 * 60 * 60_000;
export const ADMIN_ACTIVITY_COOKIE = "c21_admin_activity";
export const ADMIN_RESUME_COOKIE = "c21_admin_resume";

export function isActivityFresh(lastActivity: string | undefined | null, now = Date.now()): boolean {
  const at = Number(lastActivity);
  return Number.isFinite(at) && at > 0 && at <= now + 60_000 && now - at < ADMIN_IDLE_LIMIT_MS;
}

// Only same-site admin paths may be stored, so the resume cookie cannot become an open redirect.
export function safeAdminPath(path: unknown): string | null {
  if (typeof path !== "string" || path.length > 300) return null;
  if (!/^\/admin(?:[/?#][^\s\\]*)?$/.test(path) || path.startsWith("//")) return null;
  return path;
}

export function encodeResume(path: string, now = Date.now()): string {
  return JSON.stringify({ p: path, t: now });
}

export function resumePath(cookieValue: string | undefined | null, now = Date.now()): string | null {
  if (!cookieValue) return null;
  try {
    const parsed = JSON.parse(cookieValue) as { p?: unknown; t?: unknown };
    const path = safeAdminPath(parsed.p);
    const at = Number(parsed.t);
    if (!path || !Number.isFinite(at) || now - at >= ADMIN_RESUME_WINDOW_MS || at > now + 60_000) return null;
    return path;
  } catch {
    return null;
  }
}
