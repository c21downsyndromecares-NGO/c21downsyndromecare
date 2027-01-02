import { c21Brand } from "@/lib/branding";
import { formatMoney } from "@/lib/donation-config";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { defaultEmailTemplate, escapeHtml, renderEmailTemplate, validateEmailTemplate, type EmailTemplateKey } from "@/lib/email-templates";
import { donationsEmailAddress, enforceAutomatedNoReply, infoEmailAddress, resolveDonationSender, resolveOutreachSender } from "@/lib/email-routing";

async function loadTemplate(key: EmailTemplateKey): Promise<{ subject: string; body: string }> {
  try {
    const service = createSupabaseAdminClient();
    if (service) {
      const { data } = await service.from("email_templates").select("subject,body").eq("template_key", key).eq("enabled", true).maybeSingle();
      if (data) {
        const checked = validateEmailTemplate(key, data.subject, data.body);
        if (checked.ok) return { subject: checked.subject, body: checked.body };
      }
    }
  } catch {
    // Fall back to the built-in wording if the CMS template cannot be read.
  }
  return defaultEmailTemplate(key);
}

function layout(logoUrl: string, contentHtml: string, siteUrl: string): string {
  return `<div style="font-family:Arial,sans-serif;color:#1f2937;max-width:600px;margin:auto"><img src="${escapeHtml(logoUrl)}" alt="${c21Brand.name}" width="220">${contentHtml}<p><a href="${escapeHtml(siteUrl)}">Visit Chromosome 21 Down Syndrome Care Foundation</a></p></div>`;
}

export async function sendDonationReceipt(email: string, amountKobo: number, reference: string, donorName?: string | null, currency = "NGN"): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = resolveDonationSender();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!apiKey || !from || !siteUrl) return false;
  const amount = formatMoney(amountKobo, currency);
  const logoUrl = new URL(c21Brand.logoPath, siteUrl).toString();
  const rendered = renderEmailTemplate("donation_receipt", await loadTemplate("donation_receipt"), {
    donor_name: donorName?.trim() || "supporter", amount, reference, site_url: siteUrl,
  }, donationsEmailAddress);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `c21-donation-receipt-${reference}`,
    },
    body: JSON.stringify(enforceAutomatedNoReply({ from, to: [email], subject: rendered.subject, html: layout(logoUrl, rendered.html, siteUrl), text: rendered.text })),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  return response.ok;
}

export async function sendSubscriptionCancellation(email: string, jobId: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = resolveDonationSender();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!apiKey || !from || !siteUrl) return false;
  const logoUrl = new URL(c21Brand.logoPath, siteUrl).toString();
  const body = "Your Chromosome 21 Down Syndrome Care Foundation monthly giving subscription has been cancelled and no further payments will be taken.\n\nThank you for your support. If you did not request this, please contact Chromosome 21 Down Syndrome Care Foundation.";
  const rendered = renderEmailTemplate("donation_receipt", { subject: "Your Chromosome 21 Down Syndrome Care Foundation monthly giving subscription is cancelled", body }, {}, donationsEmailAddress);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `c21-subscription-cancellation-${jobId}` },
    body: JSON.stringify(enforceAutomatedNoReply({ from, to: [email], subject: rendered.subject, html: layout(logoUrl, rendered.html, siteUrl), text: rendered.text })),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  return response.ok;
}

export async function sendApplicationConfirmation(
  email: string,
  name: string,
  kind: string,
  siteUrl: string,
  jobId: string,
): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = resolveOutreachSender({ mode: "single" });
  if (!apiKey || !from) return false;
  const descriptions: Record<string, string> = {
    inquiry: "Your enquiry has been received.",
    enrollment: "Your programme enquiry has been received. This message does not confirm enrolment.",
    volunteer: "Your volunteer enquiry has been received.",
    event: "Your event registration request has been received. Chromosome 21 Down Syndrome Care Foundation will confirm availability separately.",
  };
  const description = descriptions[kind] ?? descriptions.inquiry;
  const logoUrl = new URL(c21Brand.logoPath, siteUrl).toString();
  const templateKey: EmailTemplateKey | null = kind === "enrollment" ? "enrolment_confirmation" : kind === "volunteer" ? "volunteer_acknowledgement" : null;
  if (templateKey) {
    const rendered = renderEmailTemplate(templateKey, await loadTemplate(templateKey), { recipient_name: name, site_url: siteUrl }, infoEmailAddress);
    const templated = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `c21-application-confirmation-${jobId}` },
      body: JSON.stringify(enforceAutomatedNoReply({ from, to: [email], subject: rendered.subject, html: layout(logoUrl, rendered.html, siteUrl), text: rendered.text })),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return templated.ok;
  }
  const rendered = renderEmailTemplate("enrolment_confirmation", {
    subject: "Chromosome 21 Down Syndrome Care Foundation has received your message",
    body: `Thank you, {{recipient_name}}.\n\n${description}\n\nPlease do not reply with medical records or sensitive child-related information.`,
  }, { recipient_name: name }, infoEmailAddress);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `c21-application-confirmation-${jobId}` },
    body: JSON.stringify(enforceAutomatedNoReply({
      from,
      to: [email],
      subject: rendered.subject,
      html: layout(logoUrl, rendered.html, siteUrl),
      text: `${rendered.text}\n\nVisit Chromosome 21 Down Syndrome Care Foundation: ${siteUrl}`,
    })),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  return response.ok;
}
