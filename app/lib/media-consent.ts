import { z } from "zod";

export type ConsentRequest = { mediaId: string; subjectName: string; purpose: string; publish: boolean };

const schema = z.object({
  mediaId: z.uuid(),
  subjectName: z.string().trim().min(1).max(120),
  purpose: z.string().trim().max(300),
  publish: z.boolean(),
});

// Validates before calling record_media_publication_consent so editors get plain-English reasons.
export function parseConsentRequest(input: ConsentRequest): { ok: true; value: ConsentRequest } | { ok: false; error: string } {
  if (!z.uuid().safeParse(input.mediaId).success) return { ok: false, error: "Select a valid media item." };
  if (!input.subjectName.trim()) return { ok: false, error: "Enter who is pictured (or the group name) so the consent record is complete." };
  if (input.subjectName.trim().length > 120) return { ok: false, error: "The name is too long (120 characters at most)." };
  if (input.purpose.trim().length > 300) return { ok: false, error: "The consent note is too long (300 characters at most)." };
  const parsed = schema.safeParse(input);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: "Check the consent details and try again." };
}

const rpcMessages: [RegExp, string][] = [
  [/alt text required/i, "Add alternative text (or mark the image decorative) before publishing."],
  [/archived/i, "Archived images can’t be published. Restore the image first."],
  [/guardian/i, "This image is linked to child-related consent that needs guardian confirmation first."],
  [/role required/i, "Your role can’t record publication consent."],
  [/media not found/i, "That image could not be found."],
];

export function consentErrorMessage(message: string | undefined): string {
  for (const [pattern, text] of rpcMessages) if (message && pattern.test(message)) return text;
  return "Consent could not be recorded, so nothing was published. Please try again or ask an administrator.";
}
