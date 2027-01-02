import { automatedMailHeaders, contactEmailAddress, resolveContactSender } from "./email-routing";

export type ContactNotification = {
  name: string;
  email: string;
  message: string;
  kind: string;
  phone?: string;
  subject?: string;
  timestamp: string;
};

export type ContactNotificationResult = { ok: true } | { ok: false; reason: "not_configured" | "provider_error"; status?: number };

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? "");

export async function sendContactNotification(
  recipient: string,
  input: ContactNotification,
  options: { apiKey?: string; fetcher?: typeof fetch; from?: string; idempotencyKey?: string } = {},
): Promise<ContactNotificationResult> {
  const apiKey = options.apiKey ?? process.env.RESEND_API_KEY;
  if (!apiKey?.trim()) return { ok: false, reason: "not_configured" };
  const fetcher = options.fetcher ?? fetch;
  const from = options.from ?? resolveContactSender();
  const subject = (input.subject?.trim() || `New ${input.kind} from ${input.name}`).replace(/[\r\n]+/g, " ").slice(0, 150);
  const details = [
    `Name: ${input.name}`, `Email: ${input.email}`, ...(input.phone ? [`Phone: ${input.phone}`] : []),
    `Type: ${input.kind}`, ...(input.subject ? [`Subject: ${input.subject}`] : []), `Received: ${input.timestamp}`, "", input.message,
    "", `For questions or support, contact ${contactEmailAddress}.`,
  ].join("\n");
  const row = (label: string, value: string) => `<tr><th align="left" style="padding:8px 12px 8px 0">${escapeHtml(label)}</th><td style="padding:8px 0">${escapeHtml(value)}</td></tr>`;
  const html = `<div style="font-family:Arial,sans-serif;color:#1f2937;max-width:640px;margin:auto"><h1 style="color:#2672b0">New message for Chromosome 21 Down Syndrome Care Foundation</h1><table>${row("Name", input.name)}${row("Email", input.email)}${input.phone ? row("Phone", input.phone) : ""}${row("Type", input.kind)}${input.subject ? row("Subject", input.subject) : ""}${row("Received", input.timestamp)}</table><h2>Message</h2><p style="white-space:pre-wrap">${escapeHtml(input.message)}</p><p>For questions or support, contact <a href="mailto:${contactEmailAddress}" style="color:#175a91;text-decoration:underline">${contactEmailAddress}</a>.</p></div>`;
  try {
    const response = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", ...(options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}) },
      body: JSON.stringify({ from, to: [recipient], reply_to: input.email, subject, html, text: details, headers: automatedMailHeaders }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok ? { ok: true } : { ok: false, reason: "provider_error", status: response.status };
  } catch {
    return { ok: false, reason: "provider_error" };
  }
}
