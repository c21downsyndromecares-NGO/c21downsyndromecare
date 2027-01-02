import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { defaultEmailTemplate, renderEmailTemplate, validateEmailTemplate } from "../app/lib/email-templates";

test("placeholder values are HTML-escaped and cannot inject markup or headers", () => {
  const rendered = renderEmailTemplate("donation_receipt",
    { subject: "Receipt for {{donor_name}}", body: "Hi {{ donor_name }},\n\nPaid {{amount}} ref {{reference}}" },
    { donor_name: `<script>alert(1)</script>\r\nBcc: evil@example.com`, amount: "₦5,000", reference: `"><img src=x onerror=alert(1)>` });
  assert.ok(!/<script|<img/i.test(rendered.html));
  assert.ok(rendered.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(rendered.html.includes("&quot;&gt;&lt;img"));
  assert.ok(!/[\r\n]/.test(rendered.subject));
  assert.equal(rendered.html.match(/<p>/g)?.length, 2);
});

test("raw HTML written by an editor in the template body is escaped too", () => {
  const rendered = renderEmailTemplate("volunteer_acknowledgement",
    { subject: "Hello", body: `<b onclick="x()">Hi</b> {{recipient_name}}` }, { recipient_name: "Ada" });
  assert.ok(!rendered.html.includes("<b"));
  assert.ok(rendered.html.includes("&lt;b onclick=&quot;x()&quot;&gt;Hi&lt;/b&gt; Ada"));
});

test("unknown placeholders are rejected on save and render as empty if present", () => {
  assert.equal(validateEmailTemplate("donation_receipt", "Subject", "Hi {{constructor}}").ok, false);
  assert.equal(validateEmailTemplate("enrolment_confirmation", "Subject", "Amount {{amount}}").ok, false);
  assert.equal(validateEmailTemplate("donation_receipt", "Two\nlines", "Body").ok, false);
  assert.equal(validateEmailTemplate("donation_receipt", "", "Body").ok, false);
  const rendered = renderEmailTemplate("donation_receipt", { subject: "s", body: "x{{__proto__}}y {{amount}}" }, { amount: "1" });
  assert.match(rendered.text, /^xy 1\n\nThis mailbox/);
});

test("built-in defaults are valid for every template", () => {
  for (const key of ["donation_receipt", "enrolment_confirmation", "volunteer_acknowledgement"] as const) {
    const template = defaultEmailTemplate(key);
    assert.equal(validateEmailTemplate(key, template.subject, template.body).ok, true, key);
  }
});

test("every transactional template includes the canonical contact link and a no-reply notice in HTML and text", () => {
  for (const key of ["donation_receipt", "enrolment_confirmation", "volunteer_acknowledgement"] as const) {
    const rendered = renderEmailTemplate(key, defaultEmailTemplate(key), {});
    assert.match(rendered.html, /This mailbox \(info@c21downsyndromecare\.org\) is unmonitored and does not accept replies/);
    assert.match(rendered.html, /href="mailto:contact@c21downsyndromecare\.org"/);
    assert.match(rendered.text, /This mailbox \(info@c21downsyndromecare\.org\) is unmonitored and does not accept replies/);
    assert.match(rendered.text, /contact@c21downsyndromecare\.org/);
  }
  const receipt = renderEmailTemplate("donation_receipt", defaultEmailTemplate("donation_receipt"), {}, "donations@c21downsyndromecare.org");
  assert.match(receipt.html, /This mailbox \(donations@c21downsyndromecare\.org\) is unmonitored/);
  assert.match(receipt.text, /This mailbox \(donations@c21downsyndromecare\.org\) is unmonitored/);
});

test("migration 202612220003 restricts template writes by role and audits edits", () => {
  const sql = readFileSync(new URL("../supabase/migrations/202612220003_c21_media_templates_cancellation.sql", import.meta.url), "utf8");
  assert.match(sql, /alter table public\.email_templates enable row level security/);
  assert.match(sql, /for all to authenticated\s+using \(public\.has_c21_role\(array\['owner','admin'\]\)\)\s+with check \(public\.has_c21_role\(array\['owner','admin'\]\)\)/);
  assert.match(sql, /create trigger audit_email_templates after insert or update or delete on public\.email_templates/);
});

test("default email templates use the full NGO name rather than the C21 short form", () => {
  for (const key of ["donation_receipt", "enrolment_confirmation", "volunteer_acknowledgement"] as const) {
    const { subject, body } = defaultEmailTemplate(key);
    assert.match(`${subject} ${body}`, /Chromosome 21 Down Syndrome Care Foundation/);
    assert.doesNotMatch(`${subject} ${body}`, /\bC21\b/);
  }
});
