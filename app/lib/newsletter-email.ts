import { c21Brand } from "./branding";
import { escapeHtml } from "./email-templates";
import { defaultNewsletterSignature } from "./newsletter";

// Pure renderer (no server imports) so the admin live preview and the sender produce identical markup.
export type BrandedEmailInput = { subject: string; body: string; signature?: string; siteUrl: string; unsubscribeUrl: string };

const blue = "#2672b0";
const gold = "#e0d00c";

const inline = (text: string) => escapeHtml(text).replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}" style="color:${blue}">${url}</a>`);

// Blank line = new paragraph; "## " = heading; lines starting "- " = bulleted list.
export function bodyToHtml(body: string): string {
  return body.replace(/\r\n/g, "\n").split(/\n{2,}/).map((block) => block.trim()).filter(Boolean).map((block) => {
    const lines = block.split("\n");
    if (block.startsWith("## ")) return `<h2 style="margin:24px 0 8px;font-size:20px;line-height:1.3;color:${blue}">${inline(block.slice(3))}</h2>`;
    if (lines.every((line) => line.startsWith("- "))) return `<ul style="margin:0 0 16px;padding-left:22px">${lines.map((line) => `<li style="margin:0 0 6px">${inline(line.slice(2))}</li>`).join("")}</ul>`;
    return `<p style="margin:0 0 16px">${lines.map(inline).join("<br>")}</p>`;
  }).join("");
}

export function renderBrandedEmail(input: BrandedEmailInput): { subject: string; html: string; text: string } {
  const signature = (input.signature?.trim() || defaultNewsletterSignature);
  const logoUrl = `${input.siteUrl}${c21Brand.logoPath}`;
  const donateUrl = `${input.siteUrl}/donate`;
  const link = (href: string, label: string) => `<a href="${escapeHtml(href)}" style="color:${blue};font-weight:bold;text-decoration:underline">${label}</a>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(input.subject)}</title></head>`
    + `<body style="margin:0;padding:0;background:#f3f6f9"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6f9"><tr><td align="center" style="padding:16px 8px">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#1f2937">`
    + `<tr><td style="padding:20px 24px;border-bottom:4px solid ${gold};background:#ffffff"><a href="${escapeHtml(input.siteUrl)}"><img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(c21Brand.name)}" width="200" style="display:block;border:0;max-width:100%;height:auto"></a></td></tr>`
    + `<tr><td style="padding:24px;font-size:16px;line-height:1.6;color:#1f2937"><h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:${blue}">${escapeHtml(input.subject)}</h1>${bodyToHtml(input.body)}`
    + `<p style="margin:24px 0 0;font-size:16px;line-height:1.6">${escapeHtml(signature).replace(/\n/g, "<br>")}</p></td></tr>`
    + `<tr><td style="padding:20px 24px;background:#eef4f9;font-size:14px;line-height:1.7;color:#374151;text-align:center">`
    + `${link(input.siteUrl, "Visit Our Website")} &nbsp;|&nbsp; ${link(donateUrl, "Support / Donate")} &nbsp;|&nbsp; ${link(input.unsubscribeUrl, "Unsubscribe")}`
    + `<br><span>${escapeHtml(c21Brand.name)}</span></td></tr></table></td></tr></table></body></html>`;
  const text = `${input.subject}\n\n${input.body.trim()}\n\n${signature}\n\n---\nVisit Our Website: ${input.siteUrl}\nSupport / Donate: ${donateUrl}\nUnsubscribe: ${input.unsubscribeUrl}\n`;
  return { subject: input.subject, html, text };
}
