import { siteConfig } from "../../lib/site-config";

export type OutreachMode = "single" | "bulk";
export type SenderEnvironment = Record<string, string | undefined>;

const sender = (value: string | undefined, fallback: string) => value?.trim() || fallback;
const branded = (email: string) => `Chromosome 21 Down Syndrome Care Foundation <${email}>`;

export function resolveOutreachSender({ mode }: { mode: OutreachMode }, env: SenderEnvironment = process.env): string {
  if (mode === "bulk") return sender(env.RESEND_FROM_NEWSLETTER, branded(siteConfig.emails.newsletter));
  return sender(env.RESEND_FROM_INFO, sender(env.C21_RECEIPT_FROM, branded(siteConfig.emails.info)));
}

export function resolveCampaignSender(mode: "all" | "specific", env: SenderEnvironment = process.env): string {
  return resolveOutreachSender({ mode: mode === "all" ? "bulk" : "single" }, env);
}

export function resolveContactRecipient(env: SenderEnvironment = process.env, siteSetting?: unknown): string {
  const configured = typeof siteSetting === "object" && siteSetting !== null && "contactEmail" in siteSetting && typeof siteSetting.contactEmail === "string"
    ? siteSetting.contactEmail.trim()
    : "";
  const address = sender(env.CONTACT_TO_EMAIL, configured || siteConfig.emails.contact);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? address : siteConfig.emails.contact;
}
