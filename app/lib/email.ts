import { c21Brand } from "@/lib/branding";

export async function sendDonationReceipt(email: string, amountKobo: number, reference: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.C21_RECEIPT_FROM;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!apiKey || !from || !siteUrl) return false;
  const amount = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(amountKobo / 100);
  const safeReference = reference.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? "");
  const logoUrl = new URL(c21Brand.logoPath, siteUrl).toString();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `c21-donation-receipt-${reference}`,
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Thank you for supporting C21",
      html: `<div style="font-family:Arial,sans-serif;color:#1f2937;max-width:600px;margin:auto"><img src="${logoUrl}" alt="${c21Brand.name}" width="220"><h1>Thank you for your contribution</h1><p>Your payment of <strong>${amount}</strong> has been verified by Paystack.</p><p>Payment reference: <code>${safeReference}</code></p><p>This receipt is for your records. Thank you for supporting inclusion and family support through C21.</p><p><a href="${siteUrl}">Visit C21</a></p></div>`,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  return response.ok;
}
