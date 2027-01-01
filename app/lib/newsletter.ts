import { z } from "zod";
import { siteConfig } from "../../lib/site-config";

export const newsletterSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  consent: z.literal(true),
  website: z.string().max(200).optional().default(""),
});

// Public visitors only ever see this wording for backend or configuration faults; the exact cause is logged and shown in the admin health check.
export const newsletterFriendlyError = `We couldn't save your subscription right now. Please try again shortly or email ${siteConfig.emails.contact}.`;

export const unsubscribeTokenPattern = /^[A-Za-z0-9_-]{43}$/;
export const isUnsubscribeToken = (value: unknown): value is string => typeof value === "string" && unsubscribeTokenPattern.test(value);

export const newsletterSignatureKey = "newsletter_signature";
export const defaultNewsletterSignature = "Warm regards,\nFrom the C21 Down Syndrome Care Foundation Team";

export type SubscriberStatus = "subscribed" | "unsubscribed";
export type SubscriberRow = { email: string; status: SubscriberStatus; subscribed_at: string | null; unsubscribed_at: string | null; consent: boolean };
export type SubscriberCounts = { active: number; total: number; unsubscribed: number };

export function countSubscribers(rows: ReadonlyArray<Pick<SubscriberRow, "status">>): SubscriberCounts {
  const active = rows.filter((row) => row.status === "subscribed").length;
  return { active, total: rows.length, unsubscribed: rows.length - active };
}

export function unsubscribeUrl(siteUrl: string, token?: string | null): string {
  return token ? `${siteUrl}/unsubscribe?token=${encodeURIComponent(token)}` : `${siteUrl}/unsubscribe`;
}

const emailSchema = z.email().max(254);

// Accepts comma, semicolon, whitespace or newline separated addresses; returns de-duplicated valid ones and the rejects.
export function parseRecipientList(raw: string | string[]): { valid: string[]; invalid: string[] } {
  const parts = (Array.isArray(raw) ? raw : [raw]).flatMap((item) => item.split(/[\s,;]+/)).map((item) => item.trim().toLowerCase()).filter(Boolean);
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const part of parts) {
    if (!emailSchema.safeParse(part).success) { if (!invalid.includes(part)) invalid.push(part); continue; }
    if (!valid.includes(part)) valid.push(part);
  }
  return { valid, invalid };
}

export const maxAdHocRecipients = 50;

export const sendSchema = z.object({
  mode: z.enum(["all", "specific"]),
  recipients: z.array(z.string()).max(maxAdHocRecipients).optional().default([]),
  subject: z.string().trim().min(1).max(150),
  body: z.string().trim().min(1).max(20_000),
  signature: z.string().trim().max(1_000).optional().default(defaultNewsletterSignature),
  confirmAll: z.boolean().optional().default(false),
});
