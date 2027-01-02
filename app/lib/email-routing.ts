export type OutreachMode = "single" | "bulk";
export type SenderEnvironment = Record<string, string | undefined>;

export const contactEmailAddress = "contact@c21downsyndromecare.org";
export const infoEmailAddress = "info@c21downsyndromecare.org";
export const newsletterEmailAddress = "newsletter@c21downsyndromecare.org";
export const donationsEmailAddress = "donations@c21downsyndromecare.org";
export const automatedMailHeaders = {
  "Auto-Submitted": "auto-generated",
  "X-Auto-Response-Suppress": "OOF, AutoReply",
} as const;

export type AutomatedEmailPayload = {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
  reply_to?: string | string[];
  replyTo?: string | string[];
};

export function enforceAutomatedNoReply(payload: AutomatedEmailPayload): Omit<AutomatedEmailPayload, "reply_to" | "replyTo"> {
  const headers = Object.fromEntries(Object.entries(payload.headers ?? {}).filter(([name]) => !["reply-to", "reply_to", "replyto"].includes(name.toLowerCase())));
  return {
    from: payload.from,
    to: payload.to,
    subject: payload.subject,
    html: payload.html,
    ...(payload.text === undefined ? {} : { text: payload.text }),
    headers: { ...headers, ...automatedMailHeaders },
  };
}

const sender = (value: string | undefined, fallback: string) => value?.trim() || fallback;
const branded = (email: string) => `Chromosome 21 Down Syndrome Care Foundation <${email}>`;

export function resolveOutreachSender({ mode }: { mode: OutreachMode }, env: SenderEnvironment = process.env): string {
  if (mode === "bulk") return sender(env.RESEND_FROM_NEWSLETTER, branded(newsletterEmailAddress));
  return sender(env.RESEND_FROM_INFO, sender(env.C21_RECEIPT_FROM, branded(infoEmailAddress)));
}

export function resolveDonationSender(env: SenderEnvironment = process.env): string {
  return sender(env.RESEND_FROM_DONATIONS, branded(donationsEmailAddress));
}

export function resolveContactSender(env: SenderEnvironment = process.env): string {
  return sender(env.RESEND_FROM_CONTACT, branded(contactEmailAddress));
}

export function resolveCampaignSender(_mode: "all" | "specific", env: SenderEnvironment = process.env): string {
  return resolveOutreachSender({ mode: "bulk" }, env);
}

export function resolveContactRecipient(env: SenderEnvironment = process.env, siteSetting?: unknown): string {
  const configured = typeof siteSetting === "object" && siteSetting !== null && "contactEmail" in siteSetting && typeof siteSetting.contactEmail === "string"
    ? siteSetting.contactEmail.trim()
    : "";
  const address = sender(env.CONTACT_TO_EMAIL, configured || contactEmailAddress);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? address : contactEmailAddress;
}

export function isContactInboundRecipient(value: string | string[] | undefined): boolean {
  const recipients = Array.isArray(value) ? value : value ? [value] : [];
  return recipients.length > 0 && recipients.every((recipient) => {
    const address = recipient.match(/<([^<>]+)>/)?.[1] ?? recipient.trim();
    return address.toLowerCase() === contactEmailAddress;
  });
}
