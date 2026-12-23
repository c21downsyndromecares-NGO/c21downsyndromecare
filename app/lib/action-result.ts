export type ActionResult<T = void> =
  | { ok: true; data?: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

type DatabaseError = { message?: string; details?: string | null; code?: string; hint?: string | null } | null | undefined;

const constraintMessages: [string, string][] = [
  ["volunteer_profiles_has_image", "A photo upload or valid photo URL is required."],
  ["volunteer_profiles_publish_requires_consent", "Documented consent must be confirmed before publishing."],
  ["volunteer_profiles_image_url_check", "Photo URL must be a https://*.supabase.co storage URL or a /path on this site."],
  ["volunteer_profiles_name_check", "Name must be between 1 and 120 characters."],
  ["volunteer_profiles_role_check", "Role must be between 1 and 120 characters."],
  ["volunteer_profiles_sort_order_check", "Display order must be 0 or higher."],
  ["media_alt_required", "Add meaningful alt text or mark the image decorative."],
  ["enforce_media_publication_consent", "This image cannot be published until a valid publication consent record is linked in Media & Consent."],
];

// Translates Postgres/PostgREST errors into plain English; never exposes SQL or constraint names.
export function formatDatabaseError(error: DatabaseError, fallback = "The record was not saved. Check the entry and try again."): string {
  const text = `${error?.message ?? ""} ${error?.details ?? ""} ${error?.hint ?? ""}`;
  for (const [name, message] of constraintMessages) if (text.includes(name)) return message;
  if (/publication consent|consent/i.test(text) && /media/i.test(text)) return constraintMessages[7][1];
  if (error?.code === "42501" || /row-level security|permission denied|JWT|not authenticated/i.test(text) || error?.code === "PGRST301") {
    return "You do not have permission to perform this action, or your session has expired. Please sign in again.";
  }
  if (error?.code === "23505" || /duplicate key|unique constraint/i.test(text)) return "A record with this identifier already exists.";
  if (error?.code === "23503") return "This record is linked to other content. Remove those links first.";
  if (error?.code === "23502") return "A required field is missing.";
  return fallback;
}

export const networkMessage = "We couldn’t reach the server. Check your internet connection and try again.";

// Browser fetch wrapper: always resolves to an ActionResult, even for network failures or non-JSON error pages.
export async function postJson<T = Record<string, unknown>>(url: string, body: unknown, fallback: string): Promise<ActionResult<T>> {
  let response: Response;
  try {
    response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    return { ok: false, error: networkMessage };
  }
  let payload: { error?: unknown } & Record<string, unknown> = {};
  try { payload = await response.json(); } catch { /* non-JSON body */ }
  if (!response.ok) return { ok: false, error: typeof payload.error === "string" && payload.error ? payload.error : response.status >= 500 ? `${fallback} Please try again shortly.` : fallback };
  return { ok: true, data: payload as T };
}
