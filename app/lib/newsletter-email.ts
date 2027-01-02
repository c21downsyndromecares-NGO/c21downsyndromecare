import { c21Brand } from "./branding";
import { contactEmailAddress, newsletterEmailAddress } from "./email-routing";
import { escapeHtml } from "./email-templates";
import { defaultNewsletterSignature } from "./newsletter";

// Pure renderer (no server imports) so the admin live preview and the sender produce identical markup.
export type BrandedEmailInput = { subject: string; body: string; signature?: string; siteUrl: string; unsubscribeUrl: string };

const blue = "#2672b0";
const gold = "#e0d00c";

const inline = (text: string) => escapeHtml(text).replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}" style="color:${blue}">${url}</a>`);

export function bodyToHtml(body: string): string {
  return body.replace(/\r\n/g, "\n").split(/\n{2,}/).map((block) => block.trim()).filter(Boolean).map((block) => {
    const lines = block.split("\n");
    const groups: { type: "ol" | "ul" | "p" | "h2"; lines: string[] }[] = [];
    for (const line of lines) {
      const type = line.startsWith("## ") ? "h2" : /^\s*\d+\.\s+/.test(line) ? "ol" : /^\s*[-*]\s+/.test(line) ? "ul" : "p";
      if (type === "h2" || groups.at(-1)?.type !== type) groups.push({ type, lines: [] });
      groups.at(-1)!.lines.push(line);
    }
    return groups.map(({ type, lines: group }) => {
      if (type === "p") return `<p style="margin:0 0 16px">${group.map(inline).join("<br>")}</p>`;
      if (type === "h2") return `<h2 style="margin:24px 0 8px;font-size:20px;line-height:1.3;color:${blue}">${inline(group[0].slice(3))}</h2>`;
      const items = group.map((line) => {
        const match = type === "ol" ? line.match(/^\s*(\d+)\.\s+/) : line.match(/^\s*[-*]\s+/);
        const value = type === "ol" ? ` value="${Number(match![1])}"` : "";
        return `<li${value} style="margin:0 0 6px">${inline(line.slice(match![0].length))}</li>`;
      }).join("");
      return `<${type} style="margin:0 0 16px;padding-left:22px">${items}</${type}>`;
    }).join("");
  }).join("");
}

export function renderBrandedEmail(input: BrandedEmailInput): { subject: string; html: string; text: string } {
  const signature = (input.signature?.trim() || defaultNewsletterSignature);
  const logoUrl = `${input.siteUrl}/logo192.png`;
  const donateUrl = `${input.siteUrl}/donate`;
  const link = (href: string, label: string) => `<a href="${escapeHtml(href)}" style="color:${blue};font-weight:bold;text-decoration:underline">${label}</a>`;
  const footerLinks = [link(input.siteUrl, "Visit Our Website"), link(donateUrl, "Support / Donate")];
  const darkRules = `.email-brand-header{background-color:#1B2A38!important}.email-brand-wordmark{color:#3B82F6!important}`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escapeHtml(input.subject)}</title>`
    + `<style>@media (prefers-color-scheme: dark){${darkRules}u + .body .email-brand-header{background-color:#1B2A38!important}u + .body .email-brand-wordmark{color:#3B82F6!important}}[data-ogsc] .email-brand-header,[data-ogsb] .email-brand-header{background-color:#1B2A38!important}[data-ogsc] .email-brand-wordmark,[data-ogsb] .email-brand-wordmark{color:#3B82F6!important}</style></head>`
    + `<body class="body" style="margin:0;padding:0;background:#f3f6f9"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6f9"><tr><td align="center" style="padding:16px 8px">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#1f2937">`
    + `<tr><td class="email-brand-header" style="padding:20px 24px;border-bottom:4px solid ${gold};background-color:#ffffff"><a href="${escapeHtml(input.siteUrl)}" style="text-decoration:none"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:10px"><img src="${escapeHtml(logoUrl)}" alt="" width="58" height="49" style="display:block;border:0"></td><td class="email-brand-wordmark" style="color:#1f2937;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.25"><strong style="font-size:17px">Chromosome 21</strong><br>Down Syndrome Care Foundation</td></tr></table></a></td></tr>`
    + `<tr><td style="padding:24px;font-size:16px;line-height:1.6;color:#1f2937"><h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:${blue}">${escapeHtml(input.subject)}</h1>${bodyToHtml(input.body)}`
    + `<p style="margin:24px 0 0;font-size:16px;line-height:1.6">${escapeHtml(signature).replace(/\n/g, "<br>")}</p></td></tr>`
    + `<tr><td style="padding:20px 24px;background:#eef4f9;font-size:14px;line-height:1.7;color:#374151;text-align:center">`
    + `${footerLinks.join(" &nbsp;|&nbsp; ")}<br>${link(input.unsubscribeUrl, "Unsubscribe")}`
    + `<br><span>This mailbox (${newsletterEmailAddress}) is unmonitored and does not accept replies. For questions or support, contact <a href="mailto:${contactEmailAddress}" style="color:#175a91;text-decoration:underline">${contactEmailAddress}</a>.</span>`
    + `<br><span>${escapeHtml(c21Brand.name)}</span></td></tr></table></td></tr></table></body></html>`;
  const text = `${input.subject}\n\n${input.body.trim()}\n\n${signature}\n\n---\nVisit Our Website: ${input.siteUrl}\nSupport / Donate: ${donateUrl}\nUnsubscribe: ${input.unsubscribeUrl}\n\nThis mailbox (${newsletterEmailAddress}) is unmonitored and does not accept replies. For questions or support, contact ${contactEmailAddress}.\n`;
  return { subject: input.subject, html, text };
}
