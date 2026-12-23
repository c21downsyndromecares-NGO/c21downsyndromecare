import "server-only";
import { consentErrorMessage, parseConsentRequest, type ConsentRequest } from "./media-consent";
import type { getAdminSession } from "./admin-auth";

type Session = NonNullable<Awaited<ReturnType<typeof getAdminSession>>>;

// Creates (or reuses) the publication consent record and publishes/unpublishes the image in one database call.
export async function applyMediaConsent(session: Session, request: ConsentRequest): Promise<{ ok: true; consentId: string } | { ok: false; error: string }> {
  const parsed = parseConsentRequest(request);
  if (!parsed.ok) return parsed;
  const { mediaId, subjectName, purpose, publish } = parsed.value;
  const { data, error } = await session.supabase.rpc("record_media_publication_consent", {
    p_media_id: mediaId, p_subject_name: subjectName, p_purpose: purpose, p_publish: publish,
  });
  if (error || !data) return { ok: false, error: consentErrorMessage(error?.message) };
  return { ok: true, consentId: data };
}
