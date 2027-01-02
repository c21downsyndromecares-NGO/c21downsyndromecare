import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { automatedMailHeaders, resolveContactSender } from "@/lib/email-routing";
import { autoReplyIdempotencyKey, autoReplyPayload, contactAddress, unmonitoredAddresses } from "../../../lib/inbound-autoreply";

export const runtime = "nodejs";

function decodeWebhookSecret(secret: string): Buffer {
  const encoded = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  return Buffer.from(encoded, "base64");
}

function verifySvix(rawBody: string, headers: Headers, secret: string): boolean {
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signatureHeader = headers.get("svix-signature");
  if (!id || !timestamp || !signatureHeader) return false;

  const timestampSeconds = Number(timestamp);
  if (!Number.isSafeInteger(timestampSeconds) || Math.abs(Date.now() / 1000 - timestampSeconds) > 300) return false;

  const signed = `${id}.${timestamp}.${rawBody}`;
  const expected = createHmac("sha256", decodeWebhookSecret(secret)).update(signed).digest("base64");
  return signatureHeader.split(" ").some((part) => {
    const supplied = part.startsWith("v1,") ? part.slice(3) : part;
    const suppliedBuffer = Buffer.from(supplied);
    const expectedBuffer = Buffer.from(expected);
    return suppliedBuffer.length === expectedBuffer.length && timingSafeEqual(suppliedBuffer, expectedBuffer);
  });
}

type InboundEmail = {
  id?: string;
  from?: string;
  to?: string | string[];
  subject?: string;
  html?: string | null;
  text?: string | null;
  reply_to?: string | string[] | null;
  replyTo?: string | string[] | null;
};

function normalizedRecipients(value: unknown): string[] {
  const values = Array.isArray(value) ? value : [value];
  return values.flatMap((entry: unknown) => {
    if (typeof entry !== "string") return [];
    return entry.split(",").flatMap((address) => {
      const trimmed = address.trim();
      const match = trimmed.match(/^[^<>]*<\s*([^<>\s,]+@[^<>\s,]+)\s*>$/)
        ?? trimmed.match(/^([^<>\s,]+@[^<>\s,]+)$/);
      return match ? [match[1].toLowerCase()] : [];
    });
  });
}

function originalSender(email: InboundEmail): string | null {
  const replyTo = email.reply_to ?? email.replyTo;
  if (typeof replyTo === "string" && replyTo.trim()) return replyTo.trim();
  if (Array.isArray(replyTo) && replyTo[0]?.trim()) return replyTo[0].trim();
  const match = email.from?.match(/<([^<>]+)>/) ?? email.from?.match(/([^\s<>]+@[^\s<>]+)/);
  return match?.[1]?.trim() || null;
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (rawBody.length > 1_000_000) return Response.json({ error: "Payload too large." }, { status: 413 });

  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret || !verifySvix(rawBody, request.headers, secret)) {
    return Response.json({ error: "Invalid Resend signature." }, { status: 401 });
  }

  let event: { type?: string; data?: { email_id?: string; to?: unknown; received_for?: unknown } } | null;
  try {
    event = JSON.parse(rawBody) as typeof event;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (event?.type !== "email.received") return Response.json({ received: true });

  const recipients = [...normalizedRecipients(event.data?.to), ...normalizedRecipients(event.data?.received_for)];
  const isContact = recipients.includes(contactAddress);
  const unmonitored = unmonitoredAddresses.find((address) => recipients.includes(address));
  if (!isContact && !unmonitored) {
    console.info("resend_inbound_dropped_non_contact");
    return Response.json({ received: true });
  }

  const emailId = event.data?.email_id;
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const forwardTo = isContact ? process.env.INBOUND_FORWARD_TO?.trim() : undefined;
  if (!emailId || !apiKey || (isContact && !forwardTo)) {
    return Response.json({ error: "Inbound forwarding is not configured." }, { status: 503 });
  }

  const received = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(emailId)}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!received.ok) return Response.json({ error: "Received email could not be fetched." }, { status: 502 });

  const email = await received.json() as InboundEmail;
  if (!isContact && unmonitored) {
    const reply = autoReplyPayload(email, unmonitored);
    if (!reply) return Response.json({ received: true });
    const sent = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": autoReplyIdempotencyKey(reply.sender, new Date()),
      },
      body: JSON.stringify(reply.payload),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (sent.status === 409) {
      const error: unknown = await sent.json();
      if (error && typeof error === "object" && "name" in error && error.name === "invalid_idempotent_request") {
        return Response.json({ received: true });
      }
    }
    if (!sent.ok) return Response.json({ error: "Inbound auto-reply could not be sent." }, { status: 502 });
    return Response.json({ received: true });
  }

  if (!forwardTo) return Response.json({ error: "Inbound forwarding is not configured." }, { status: 503 });
  const sender = originalSender(email);
  if (!sender) return Response.json({ error: "Original sender could not be determined." }, { status: 400 });

  const forwarded = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `c21-inbound-${emailId}`,
    },
    body: JSON.stringify({
      from: resolveContactSender(),
      to: forwardTo.split(",").map((address) => address.trim()).filter(Boolean),
      subject: email.subject ? `Fwd: ${email.subject}` : "Forwarded Chromosome 21 Down Syndrome Care Foundation email",
      html: email.html ?? undefined,
      text: email.text ?? undefined,
      reply_to: sender,
      headers: automatedMailHeaders,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  if (!forwarded.ok) return Response.json({ error: "Inbound email could not be forwarded." }, { status: 502 });
  return Response.json({ received: true });
}
