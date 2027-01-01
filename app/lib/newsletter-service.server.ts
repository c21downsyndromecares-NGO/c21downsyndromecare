import "server-only";
import { randomBytes } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/site-url";
import { c21Brand } from "@/lib/branding";
import { renderBrandedEmail } from "@/lib/newsletter-email";
import { resolveCampaignSender, resolveOutreachSender, type OutreachMode } from "@/lib/email-routing";
import {
  countSubscribers, defaultNewsletterSignature, isUnsubscribeToken, newsletterSignatureKey, unsubscribeUrl,
  type SubscriberCounts, type SubscriberRow, type SubscriberStatus,
} from "@/lib/newsletter";

export type SubscribeFailure = "not_configured" | "storage_failed";
export type SubscribeResult = { ok: true; created: boolean } | { ok: false; reason: SubscribeFailure };

export const newSubscriberToken = () => randomBytes(32).toString("base64url");
export const newsletterSender = (mode: OutreachMode = "bulk") => resolveOutreachSender({ mode });
export const newsletterEmailConfigured = () => Boolean(process.env.RESEND_API_KEY?.trim());

type ResendPayload = { from: string; to: string[]; subject: string; html: string; text: string; headers?: Record<string, string> };

export async function sendResendBatch(payloads: ResendPayload[], idempotencyKey: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return false;
  try {
    const response = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(payloads),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export const listUnsubscribeHeaders = (url: string) => ({ "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });

async function sendWelcome(email: string, token: string): Promise<void> {
  if (!newsletterEmailConfigured()) return;
  const siteUrl = getSiteUrl();
  const link = unsubscribeUrl(siteUrl, token);
  const rendered = renderBrandedEmail({
    subject: `Welcome to ${c21Brand.name} updates`,
    body: "Thank you for subscribing. We will share news, events and ways to get involved.\n\nYou can unsubscribe at any time using the link below.",
    signature: defaultNewsletterSignature, siteUrl, unsubscribeUrl: link,
  });
  const sent = await sendResendBatch([{ from: newsletterSender("single"), to: [email], subject: rendered.subject, html: rendered.html, text: rendered.text, headers: listUnsubscribeHeaders(link) }], `c21-newsletter-welcome-${token}`);
  if (!sent) console.error("[newsletter] welcome email could not be sent; check the Resend settings in the admin health check.");
}

export async function subscribeEmail(email: string): Promise<SubscribeResult> {
  const service = createSupabaseAdminClient();
  if (!service) { console.error("[newsletter] signup failed: Supabase service role is not configured."); return { ok: false, reason: "not_configured" }; }
  const now = new Date().toISOString();
  const existing = await service.from("newsletter_subscribers").select("id,status,unsubscribe_token").eq("email", email).maybeSingle();
  if (existing.error) { console.error(`[newsletter] signup failed: lookup error ${existing.error.code ?? ""}`); return { ok: false, reason: "storage_failed" }; }
  if (existing.data?.status === "subscribed") return { ok: true, created: false };
  if (existing.data) {
    const { error } = await service.from("newsletter_subscribers").update({ status: "subscribed", consent: true, consent_at: now, subscribed_at: now, unsubscribed_at: null }).eq("id", existing.data.id);
    if (error) { console.error(`[newsletter] signup failed: update error ${error.code ?? ""}`); return { ok: false, reason: "storage_failed" }; }
    await sendWelcome(email, existing.data.unsubscribe_token);
    return { ok: true, created: false };
  }
  const token = newSubscriberToken();
  const { error } = await service.from("newsletter_subscribers").insert({ email, status: "subscribed", consent: true, consent_at: now, subscribed_at: now, unsubscribe_token: token });
  if (error) {
    // A concurrent duplicate signup is a success for the visitor.
    if (error.code === "23505") return { ok: true, created: false };
    console.error(`[newsletter] signup failed: insert error ${error.code ?? ""}`);
    return { ok: false, reason: "storage_failed" };
  }
  await sendWelcome(email, token);
  return { ok: true, created: true };
}

export async function findByToken(token: string): Promise<{ id: string; email: string; status: SubscriberStatus } | null> {
  if (!isUnsubscribeToken(token)) return null;
  const service = createSupabaseAdminClient();
  if (!service) return null;
  const { data } = await service.from("newsletter_subscribers").select("id,email,status").eq("unsubscribe_token", token).maybeSingle();
  return data ? { id: data.id, email: data.email, status: data.status as SubscriberStatus } : null;
}

export async function setSubscriptionByToken(token: string, status: SubscriberStatus): Promise<boolean> {
  const found = await findByToken(token);
  const service = createSupabaseAdminClient();
  if (!found || !service) return false;
  if (found.status === status) return true;
  const now = new Date().toISOString();
  const patch = status === "unsubscribed" ? { status, unsubscribed_at: now } : { status, consent: true, consent_at: now, subscribed_at: now, unsubscribed_at: null };
  const { error } = await service.from("newsletter_subscribers").update(patch).eq("id", found.id);
  return !error;
}

export async function listSubscribers(): Promise<SubscriberRow[] | null> {
  const service = createSupabaseAdminClient();
  if (!service) return null;
  const { data, error } = await service.from("newsletter_subscribers").select("email,status,subscribed_at,unsubscribed_at,consent").order("subscribed_at", { ascending: false }).limit(50_000);
  return error ? null : (data as SubscriberRow[]);
}

export type OutreachSummary = { available: boolean; counts: SubscriberCounts; signature: string; emailConfigured: boolean; senders: { single: string; bulk: string }; campaigns: { id: string; subject: string; recipient_count: number; sent_count: number; failed_count: number; status: string; created_at: string }[] };

export async function getSignature(): Promise<string> {
  const service = createSupabaseAdminClient();
  if (!service) return defaultNewsletterSignature;
  const { data } = await service.from("site_settings").select("value").eq("setting_key", newsletterSignatureKey).maybeSingle();
  const text = (data?.value as { text?: unknown } | null)?.text;
  return typeof text === "string" && text.trim() ? text : defaultNewsletterSignature;
}

export async function saveSignature(text: string, userId: string): Promise<boolean> {
  const service = createSupabaseAdminClient();
  if (!service) return false;
  const { error } = await service.from("site_settings").upsert({ setting_key: newsletterSignatureKey, value: { text }, status: "published", updated_by: userId, created_by: userId }, { onConflict: "setting_key" });
  return !error;
}

export async function getOutreachSummary(): Promise<OutreachSummary> {
  const service = createSupabaseAdminClient();
  const rows = await listSubscribers();
  const base = { signature: await getSignature(), emailConfigured: newsletterEmailConfigured(), senders: { single: newsletterSender("single"), bulk: newsletterSender("bulk") } };
  if (!service || !rows) return { ...base, available: false, counts: { active: 0, total: 0, unsubscribed: 0 }, campaigns: [] };
  const { data } = await service.from("newsletter_campaigns").select("id,subject,recipient_count,sent_count,failed_count,status,created_at").order("created_at", { ascending: false }).limit(5);
  return { ...base, available: true, counts: countSubscribers(rows), campaigns: data ?? [] };
}

export type SendOutcome = { ok: true; sent: number; failed: number; logged: boolean } | { ok: false; error: string; status: number };

const chunk = <T,>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));

export async function sendCampaign(input: { mode: "all" | "specific"; recipients: string[]; subject: string; body: string; signature: string; userId: string }): Promise<SendOutcome> {
  const service = createSupabaseAdminClient();
  if (!service) return { ok: false, status: 503, error: "Supabase is not configured, so recipients cannot be loaded. See the Sitewide Health check." };
  if (!newsletterEmailConfigured()) return { ok: false, status: 503, error: "Resend is not fully configured (API key and sender address). See the Sitewide Health check." };
  const siteUrl = getSiteUrl();
  const { data: subscribers, error } = input.mode === "all"
    ? await service.from("newsletter_subscribers").select("email,unsubscribe_token").eq("status", "subscribed").limit(50_000)
    : await service.from("newsletter_subscribers").select("email,unsubscribe_token").eq("status", "subscribed").in("email", input.recipients);
  if (error) return { ok: false, status: 502, error: "Subscribers could not be loaded. Check that the newsletter migration has been applied." };
  const tokens = new Map((subscribers ?? []).map((row) => [row.email, row.unsubscribe_token]));
  const targets = input.mode === "all" ? [...tokens.keys()] : input.recipients;
  if (!targets.length) return { ok: false, status: 400, error: "There are no recipients to send to." };

  const campaign = await service.from("newsletter_campaigns").insert({ subject: input.subject, body: input.body, signature: input.signature, recipient_mode: input.mode, recipient_count: targets.length, status: "sending", sent_by: input.userId }).select("id").maybeSingle();
  const campaignId = campaign.data?.id ?? `adhoc-${randomBytes(8).toString("hex")}`;

  const from = resolveCampaignSender(input.mode);
  let sent = 0;
  let failed = 0;
  for (const [index, group] of chunk(targets, 100).entries()) {
    const payloads = group.map((email) => {
      const link = unsubscribeUrl(siteUrl, tokens.get(email));
      const rendered = renderBrandedEmail({ subject: input.subject, body: input.body, signature: input.signature, siteUrl, unsubscribeUrl: link });
      return { from, to: [email], subject: rendered.subject, html: rendered.html, text: rendered.text, ...(tokens.has(email) ? { headers: listUnsubscribeHeaders(link) } : {}) };
    });
    if (await sendResendBatch(payloads, `c21-campaign-${campaignId}-${index}`)) sent += group.length; else failed += group.length;
  }
  const status = failed === 0 ? "sent" : sent === 0 ? "failed" : "partial";
  if (campaign.data?.id) await service.from("newsletter_campaigns").update({ sent_count: sent, failed_count: failed, status }).eq("id", campaign.data.id);
  return { ok: true, sent, failed, logged: Boolean(campaign.data?.id) };
}
