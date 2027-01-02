import { createHash } from "node:crypto";

export const contactAddress = "contact@c21downsyndromecare.org";
export const unmonitoredAddresses = [
  "info@c21downsyndromecare.org",
  "newsletter@c21downsyndromecare.org",
  "donations@c21downsyndromecare.org",
] as const;
export type UnmonitoredAddress = typeof unmonitoredAddresses[number];

type ReceivedEmail = {
  from?: unknown;
  subject?: unknown;
  headers?: unknown;
  message_id?: unknown;
};

function mailbox(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const address = trimmed.match(/^[^<>]*<\s*([^<>\s]+)\s*>$/)?.[1] ?? trimmed;
  if (address.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(address)) return null;
  const [local, domain] = address.toLowerCase().split("@");
  if (local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")
    || !domain.includes(".") || domain.split(".").some((part) => !part || part.length > 63 || part.startsWith("-") || part.endsWith("-"))) return null;
  return `${local}@${domain}`;
}

export function autoReplyPayload(email: ReceivedEmail, address: UnmonitoredAddress) {
  const sender = mailbox(email.from);
  if (!sender || sender.endsWith("@c21downsyndromecare.org") || /^(mailer-daemon|postmaster)@/i.test(sender)) return null;
  if (!email.headers || typeof email.headers !== "object" || Array.isArray(email.headers)) return null;

  const headers = new Map<string, string>();
  for (const [name, value] of Object.entries(email.headers)) {
    if (typeof value !== "string") return null;
    const key = name.toLowerCase();
    if (headers.has(key)) return null;
    headers.set(key, value.trim());
  }
  const autoSubmitted = headers.get("auto-submitted");
  const precedence = headers.get("precedence")?.toLowerCase();
  const returnPath = headers.get("return-path");
  const returnMailbox = returnPath === undefined ? null : mailbox(returnPath);
  if ((autoSubmitted !== undefined && autoSubmitted.toLowerCase() !== "no")
    || (precedence !== undefined && ["bulk", "junk", "list"].includes(precedence))
    || headers.has("list-id") || headers.has("list-unsubscribe")
    || (returnPath !== undefined && (!returnMailbox || /^(mailer-daemon|postmaster)@/i.test(returnMailbox)))
    || (typeof email.subject === "string" && /^(automatic reply:|auto:|out of office|undeliverable|delivery status notification)/i.test(email.subject.trim()))) return null;

  const messageId = typeof email.message_id === "string" && /^[\x21-\x7e]+$/.test(email.message_id) && email.message_id.length <= 998
    ? email.message_id : null;
  const text = `${address} is an automated, unmonitored mailbox. For inquiries, donation support, or newsletter help, please contact ${contactAddress}.`;
  return {
    sender,
    payload: {
      from: `Chromosome 21 Down Syndrome Care Foundation <${address}>`,
      to: [sender],
      subject: "Automatic reply: Please contact Chromosome 21 Down Syndrome Care Foundation",
      text,
      html: `<div style="font-family:Arial,sans-serif;color:#1f2937;max-width:600px;margin:auto"><h1>Chromosome 21 Down Syndrome Care Foundation</h1><p>${address} is an automated, unmonitored mailbox. For inquiries, donation support, or newsletter help, please contact <a href="mailto:${contactAddress}">${contactAddress}</a>.</p></div>`,
      reply_to: contactAddress,
      headers: {
        "Auto-Submitted": "auto-replied",
        "X-Auto-Response-Suppress": "All",
        ...(messageId ? { "In-Reply-To": messageId, References: messageId } : {}),
      },
    },
  };
}

export function autoReplyIdempotencyKey(sender: string, date: Date): string {
  const senderDigest = createHash("sha256").update(sender).digest("hex");
  return `noreply-autoreply:${senderDigest}:${date.toISOString().slice(0, 10)}`;
}
