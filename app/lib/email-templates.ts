import { contactEmailAddress, infoEmailAddress } from "./email-routing";

export const emailTemplateKeys = ["donation_receipt", "enrolment_confirmation", "volunteer_acknowledgement"] as const;
export type EmailTemplateKey = (typeof emailTemplateKeys)[number];

export type EmailTemplateDefinition = {
  label: string;
  placeholders: readonly string[];
  defaultSubject: string;
  defaultBody: string;
  sampleValues: Record<string, string>;
};

export const emailTemplateDefinitions: Record<EmailTemplateKey, EmailTemplateDefinition> = {
  donation_receipt: {
    label: "Donation receipt",
    placeholders: ["donor_name", "amount", "reference", "site_url"],
    defaultSubject: "Thank you for supporting Chromosome 21 Down Syndrome Care Foundation",
    defaultBody: "Dear {{donor_name}},\n\nYour payment of {{amount}} has been verified by Paystack.\n\nPayment reference: {{reference}}\n\nThis receipt is for your records. Thank you for supporting inclusion and family support through Chromosome 21 Down Syndrome Care Foundation.",
    sampleValues: { donor_name: "Sample Supporter", amount: "₦5,000", reference: "c21_sample_reference", site_url: "https://example.org" },
  },
  enrolment_confirmation: {
    label: "Programme enquiry confirmation",
    placeholders: ["recipient_name", "site_url"],
    defaultSubject: "Chromosome 21 Down Syndrome Care Foundation has received your programme enquiry",
    defaultBody: "Thank you, {{recipient_name}}.\n\nYour programme enquiry has been received. This message does not confirm enrolment.\n\nPlease do not reply with medical records or sensitive child-related information.",
    sampleValues: { recipient_name: "Sample Parent", site_url: "https://example.org" },
  },
  volunteer_acknowledgement: {
    label: "Volunteer acknowledgement",
    placeholders: ["recipient_name", "site_url"],
    defaultSubject: "Chromosome 21 Down Syndrome Care Foundation has received your volunteer enquiry",
    defaultBody: "Thank you, {{recipient_name}}.\n\nYour volunteer enquiry has been received. A member of the Chromosome 21 Down Syndrome Care Foundation team will review it.\n\nPlease do not reply with medical records or sensitive child-related information.",
    sampleValues: { recipient_name: "Sample Volunteer", site_url: "https://example.org" },
  },
};

export const emailTemplateLimits = { subject: 200, body: 5000 } as const;

const placeholderPattern = /\{\{\s*([a-z_]+)\s*\}\}/g;

export function isEmailTemplateKey(value: unknown): value is EmailTemplateKey {
  return typeof value === "string" && (emailTemplateKeys as readonly string[]).includes(value);
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"'`]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" })[character] ?? "");
}

function cleanValue(value: unknown): string {
  // Control characters (including CR/LF) are removed so values cannot inject headers or extra lines.
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 500);
}

export type TemplateValidation = { ok: true; subject: string; body: string } | { ok: false; error: string };

export function validateEmailTemplate(key: EmailTemplateKey, subjectInput: unknown, bodyInput: unknown): TemplateValidation {
  if (typeof subjectInput !== "string" || typeof bodyInput !== "string") return { ok: false, error: "Enter a subject and message body." };
  const subject = subjectInput.trim();
  const body = bodyInput.replace(/\r\n/g, "\n").trim();
  if (!subject || !body) return { ok: false, error: "Enter a subject and message body." };
  if (subject.length > emailTemplateLimits.subject || body.length > emailTemplateLimits.body) return { ok: false, error: "The subject or message body is too long." };
  if (/[\r\n]/.test(subject)) return { ok: false, error: "The subject must be a single line." };
  const allowed = emailTemplateDefinitions[key].placeholders;
  for (const text of [subject, body]) {
    for (const match of text.matchAll(placeholderPattern)) {
      if (!allowed.includes(match[1])) return { ok: false, error: `{{${match[1]}}} is not available in this template. Allowed: ${allowed.map((name) => `{{${name}}}`).join(", ")}.` };
    }
  }
  return { ok: true, subject, body };
}

function interpolate(text: string, values: Record<string, unknown>, allowed: readonly string[], escape: (value: string) => string): string {
  // Literal template text and substituted values are both escaped, so authors cannot inject markup.
  let output = "";
  let last = 0;
  for (const match of text.matchAll(placeholderPattern)) {
    const start = match.index ?? 0;
    output += escape(text.slice(last, start));
    const name = match[1];
    output += allowed.includes(name) && Object.hasOwn(values, name) ? escape(cleanValue(values[name])) : "";
    last = start + match[0].length;
  }
  return output + escape(text.slice(last));
}

export type RenderedEmail = { subject: string; text: string; html: string };

export function renderEmailTemplate(
  key: EmailTemplateKey,
  template: { subject: string; body: string },
  values: Record<string, unknown>,
  mailbox = infoEmailAddress,
): RenderedEmail {
  const allowed = emailTemplateDefinitions[key].placeholders;
  const identity = (value: string) => value;
  const subject = interpolate(template.subject, values, allowed, identity).replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  const textBody = interpolate(template.body, values, allowed, identity);
  const htmlBody = interpolate(template.body.replace(/\r\n/g, "\n"), values, allowed, escapeHtml)
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${paragraph.trim().replace(/\n/g, "<br>")}</p>`)
    .join("");
  const text = `${textBody}\n\nThis mailbox (${mailbox}) is unmonitored and does not accept replies. For questions or support, contact ${contactEmailAddress}.`;
  const html = `${htmlBody}<p style="color:#374151;font-size:14px;line-height:1.6">This mailbox (${escapeHtml(mailbox)}) is unmonitored and does not accept replies. For questions or support, contact <a href="mailto:${contactEmailAddress}" style="color:#175a91;text-decoration:underline">${contactEmailAddress}</a>.</p>`;
  return { subject, text, html };
}

export function defaultEmailTemplate(key: EmailTemplateKey): { subject: string; body: string } {
  const definition = emailTemplateDefinitions[key];
  return { subject: definition.defaultSubject, body: definition.defaultBody };
}
