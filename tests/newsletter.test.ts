import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import test from "node:test";
import { countSubscribers, defaultNewsletterSignature, isUnsubscribeToken, newsletterFriendlyError, parseRecipientList, sendSchema, unsubscribeUrl, type SubscriberRow } from "../app/lib/newsletter";
import { createSubscribeHandler, createUnsubscribeHandler, withNewsletterAdmin } from "../app/lib/newsletter-handlers";
import { bodyToHtml, renderBrandedEmail } from "../app/lib/newsletter-email";
import { buildSubscribersDocx, buildSubscribersXlsx } from "../app/lib/newsletter-reports";
import { buildHealthChecks, runHealthChecks, type HealthDeps } from "../app/lib/sitewide-health";
import {
  contactEmailAddress, donationsEmailAddress, enforceAutomatedNoReply, isContactInboundRecipient,
  resolveCampaignSender, resolveContactRecipient, resolveContactSender, resolveDonationSender,
  resolveOutreachSender,
} from "../app/lib/email-routing";
import { sendContactNotification } from "../app/lib/contact-notification";
import { siteConfig } from "../lib/site-config";

const post = (body: unknown, origin = "https://site.test") => new Request("https://site.test/api/newsletter", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) });
const valid = { email: "Friend@Example.org", consent: true, website: "" };

test("signup validates input and normalises the email", async () => {
  let saved = "";
  const POST = createSubscribeHandler({ allow: () => true, subscribe: async (email) => { saved = email; return { ok: true, created: true }; } });
  assert.equal((await POST(post(valid))).status, 201);
  assert.equal(saved, "friend@example.org");
  assert.equal((await POST(post({ ...valid, consent: false }))).status, 400);
  assert.equal((await POST(post({ ...valid, email: "nope" }))).status, 400);
  assert.equal((await POST(post({ ...valid, website: "spam" }))).status, 400);
  assert.equal((await POST(post(valid, "https://evil.test"))).status, 403);
});

test("signup faults show a friendly message and never leak configuration state", async () => {
  for (const reason of ["not_configured", "storage_failed"] as const) {
    const POST = createSubscribeHandler({ allow: () => true, subscribe: async () => ({ ok: false, reason }) });
    const response = await POST(post(valid));
    const { error } = await response.json() as { error: string };
    assert.equal(response.status, 503);
    assert.equal(error, newsletterFriendlyError);
    assert.match(error, /contact@c21downsyndromecare\.org/);
    assert.doesNotMatch(error, /configured|supabase|resend/i);
  }
  const thrown = await createSubscribeHandler({ allow: () => true, subscribe: async () => { throw new Error("SUPABASE_SERVICE_ROLE_KEY missing"); } })(post(valid));
  assert.doesNotMatch(JSON.stringify(await thrown.json()), /SERVICE_ROLE/);
  assert.equal((await createSubscribeHandler({ allow: () => false, subscribe: async () => ({ ok: true, created: true }) })(post(valid))).status, 429);
});

test("unsubscribe tokens must be 43-char url-safe secrets", async () => {
  const token = randomBytes(32).toString("base64url");
  assert.equal(isUnsubscribeToken(token), true);
  for (const bad of ["", "short", `${token}x`, "a b".padEnd(43, "a"), undefined, null]) assert.equal(isUnsubscribeToken(bad), false);
  const calls: string[] = [];
  const POST = createUnsubscribeHandler({ setStatus: async (value) => { calls.push(value); return value === token; } });
  assert.equal((await POST(new Request("https://site.test/api/newsletter/unsubscribe?token=bad", { method: "POST" }))).status, 400);
  assert.equal((await POST(new Request(`https://site.test/api/newsletter/unsubscribe?token=${"A".repeat(43)}`, { method: "POST" }))).status, 404);
  assert.equal((await POST(new Request(`https://site.test/api/newsletter/unsubscribe?token=${token}`, { method: "POST" }))).status, 200);
  assert.deepEqual(calls, ["A".repeat(43), token]);
  assert.equal(unsubscribeUrl("https://site.test", token), `https://site.test/unsubscribe?token=${token}`);
});

test("branded email includes logo, signature, website, donate and unsubscribe links", () => {
  const unsubscribe = "https://site.test/unsubscribe?token=abc";
  const custom = renderBrandedEmail({ subject: "Hi <b>", body: "Hello\n\n## News\n\n- one\n- two", signature: "Thanks,\nAmaka", siteUrl: "https://site.test", unsubscribeUrl: unsubscribe });
  assert.match(custom.html, /src="https:\/\/site\.test\/logo192\.png"/);
  assert.match(custom.html, /Thanks,<br>Amaka/);
  assert.match(custom.html, /href="https:\/\/site\.test"[^>]*>Visit Our Website/);
  assert.match(custom.html, /href="https:\/\/site\.test\/donate"[^>]*>Support \/ Donate/);
  assert.match(custom.html, /href="https:\/\/site\.test\/unsubscribe\?token=abc"[^>]*>Unsubscribe/);
  assert.match(custom.html, /This mailbox \(newsletter@c21downsyndromecare\.org\) is unmonitored and does not accept replies/);
  assert.match(custom.html, /href="mailto:contact@c21downsyndromecare\.org"/);
  assert.match(custom.html, /<li[^>]*>one<\/li>/);
  assert.doesNotMatch(custom.html, /Hi <b>/);
  assert.match(custom.text, /Unsubscribe: https:\/\/site\.test\/unsubscribe\?token=abc/);
  assert.match(custom.text, /This mailbox \(newsletter@c21downsyndromecare\.org\) is unmonitored and does not accept replies/);
  assert.match(custom.text, /contact@c21downsyndromecare\.org/);
  const fallback = renderBrandedEmail({ subject: "S", body: "B", signature: "  ", siteUrl: "https://site.test", unsubscribeUrl: unsubscribe });
  assert.match(fallback.html, /Warm regards,<br>From the C21 Down Syndrome Care Foundation Team/);
  assert.equal(defaultNewsletterSignature.split("\n").length, 2);
});

test("newsletter header supplies light and dark brand lockup styles", () => {
  const { html } = renderBrandedEmail({ subject: "News", body: "Hello", siteUrl: "https://site.test", unsubscribeUrl: "https://site.test/unsubscribe?token=abc" });
  assert.match(html, /class="email-brand-header"[^>]*background-color:#ffffff/);
  assert.match(html, /class="email-brand-wordmark"[^>]*color:#1f2937/);
  assert.match(html, /<strong[^>]*>Chromosome 21<\/strong><br>Down Syndrome Care Foundation/);
  assert.match(html, /@media \(prefers-color-scheme: dark\).*?\.email-brand-header\{background-color:#1B2A38!important\}.*?\.email-brand-wordmark\{color:#3B82F6!important\}/);
  for (const hook of ["[data-ogsc]", "[data-ogsb]", "u + .body"]) assert.ok(html.includes(`${hook} .email-brand-wordmark`));
});

test("newsletter lists distinguish numbered and bullet lines even without blank separators", () => {
  const html = bodyToHtml("Intro\n1. First <update>\n2. Second\n- Bullet\n* Another\nClosing");
  assert.match(html, /<p[^>]*>Intro<\/p><ol[^>]*><li value="1"[^>]*>First &lt;update&gt;<\/li><li value="2"[^>]*>Second<\/li><\/ol><ul[^>]*><li[^>]*>Bullet<\/li><li[^>]*>Another<\/li><\/ul><p[^>]*>Closing<\/p>/);
  assert.doesNotMatch(html, /<li[^>]*>\d+\./);
  assert.match(bodyToHtml("3. Third"), /<li value="3"[^>]*>Third<\/li>/);
  assert.match(bodyToHtml("## Updates\n1. First"), /<\/h2><ol[^>]*><li value="1"[^>]*>First<\/li><\/ol>/);
});

test("newsletter footer separates website and donate links from unsubscribe", () => {
  const { html } = renderBrandedEmail({ subject: "News", body: "Hello", siteUrl: "https://site.test", unsubscribeUrl: "https://site.test/unsubscribe?token=abc&source=email" });
  assert.match(html, />Visit Our Website<\/a> &nbsp;\|&nbsp; <a [^>]*>Support \/ Donate<\/a><br><a href="https:\/\/site\.test\/unsubscribe\?token=abc&amp;source=email"[^>]*>Unsubscribe<\/a>/);
  assert.doesNotMatch(html, /Support \/ Donate<\/a>\s*(?:&nbsp;|\s)*\|/);
});

test("recipient parsing and send validation", () => {
  assert.deepEqual(parseRecipientList("a@x.org, B@x.org;a@x.org nope"), { valid: ["a@x.org", "b@x.org"], invalid: ["nope"] });
  assert.equal(sendSchema.safeParse({ mode: "all", subject: "", body: "x" }).success, false);
  assert.equal(sendSchema.safeParse({ mode: "specific", recipients: ["a@x.org"], subject: "S", body: "B" }).success, true);
});

test("public contact address defaults and supports published site settings or environment override", () => {
  assert.equal(siteConfig.emails.contact, "contact@c21downsyndromecare.org");
  assert.equal(resolveContactRecipient({}), "contact@c21downsyndromecare.org");
  assert.equal(resolveContactRecipient({}, { contactEmail: "site@example.org" }), "site@example.org");
  assert.equal(resolveContactRecipient({ CONTACT_TO_EMAIL: "env@example.org" }, { contactEmail: "site@example.org" }), "env@example.org");
  assert.equal(resolveContactRecipient({ CONTACT_TO_EMAIL: "not-an-email" }), "contact@c21downsyndromecare.org");
});

test("contact form notification uses the configured recipient and submitter reply-to, with escaped HTML and text", async () => {
  let sentUrl = "";
  let sentInit: RequestInit | undefined;
  const recipient = resolveContactRecipient({ CONTACT_TO_EMAIL: "contact@c21downsyndromecare.org" });
  const result = await sendContactNotification(recipient, {
    name: "A <Visitor>", email: "visitor@example.org", phone: "+234 123", subject: "Question",
    message: "Hello <script>please help</script>", kind: "inquiry", timestamp: "2027-01-01T12:00:00.000Z",
  }, {
    apiKey: "re_test", fetcher: async (url, init) => { sentUrl = String(url); sentInit = init; return new Response(null, { status: 200 }); },
  });
  assert.deepEqual(result, { ok: true });
  assert.equal(sentUrl, "https://api.resend.com/emails");
  const payload = JSON.parse(String(sentInit?.body)) as { to: string[]; reply_to: string; from: string; html: string; text: string; headers: Record<string, string> };
  assert.deepEqual(payload.to, ["contact@c21downsyndromecare.org"]);
  assert.equal(payload.reply_to, "visitor@example.org");
  assert.match(payload.from, /contact@c21downsyndromecare\.org/);
  assert.deepEqual(payload.headers, { "Auto-Submitted": "auto-generated", "X-Auto-Response-Suppress": "OOF, AutoReply" });
  assert.match(payload.html, /A &lt;Visitor&gt;/);
  assert.doesNotMatch(payload.html, /<script>/);
  assert.match(payload.text, /Hello <script>please help<\/script>/);
  assert.deepEqual(await sendContactNotification(recipient, { name: "A", email: "a@b.org", message: "x", kind: "inquiry", timestamp: "now" }, { apiKey: "" }), { ok: false, reason: "not_configured" });
});

test("sender resolution separates specific and bulk campaigns while honoring their overrides", () => {
  assert.equal(resolveOutreachSender({ mode: "single" }, {}), "Chromosome 21 Down Syndrome Care Foundation <info@c21downsyndromecare.org>");
  assert.equal(resolveOutreachSender({ mode: "bulk" }, {}), "Chromosome 21 Down Syndrome Care Foundation <newsletter@c21downsyndromecare.org>");
  assert.equal(resolveContactSender({}), "Chromosome 21 Down Syndrome Care Foundation <contact@c21downsyndromecare.org>");
  assert.equal(resolveDonationSender({}), "Chromosome 21 Down Syndrome Care Foundation <donations@c21downsyndromecare.org>");
  assert.equal(resolveDonationSender({ RESEND_FROM_DONATIONS: "Donations <verified@example.org>" }), "Donations <verified@example.org>");
  assert.equal(resolveOutreachSender({ mode: "single" }, { RESEND_FROM_INFO: "Specific <specific@example.org>" }), "Specific <specific@example.org>");
  assert.equal(resolveOutreachSender({ mode: "single" }, { C21_RECEIPT_FROM: "Receipt <receipt@example.org>" }), "Receipt <receipt@example.org>");
  assert.equal(resolveOutreachSender({ mode: "bulk" }, { RESEND_FROM_NEWSLETTER: "Bulk <bulk@example.org>" }), "Bulk <bulk@example.org>");
  assert.equal(resolveOutreachSender({ mode: "bulk" }, { C21_RECEIPT_FROM: "Legacy <old@example.org>" }), "Chromosome 21 Down Syndrome Care Foundation <newsletter@c21downsyndromecare.org>");
  assert.equal(resolveCampaignSender("specific", {}), resolveOutreachSender({ mode: "bulk" }, {}));
  assert.equal(resolveCampaignSender("all", {}), resolveOutreachSender({ mode: "bulk" }, {}));
});

test("automated outgoing payloads strip all reply-to variants and enforce auto-mail headers", () => {
  const payload = enforceAutomatedNoReply({
    from: "Chromosome 21 Down Syndrome Care Foundation <info@c21downsyndromecare.org>",
    to: ["person@example.org"], subject: "Automated", html: "<p>Text</p>", text: "Text",
    headers: { "List-Unsubscribe": "<https://example.org/unsubscribe>", "Reply-To": "info@c21downsyndromecare.org" },
    reply_to: "info@c21downsyndromecare.org",
    replyTo: "newsletter@c21downsyndromecare.org",
  });
  assert.equal(Object.hasOwn(payload, "reply_to"), false);
  assert.equal(Object.hasOwn(payload, "replyTo"), false);
  assert.deepEqual(payload.headers, {
    "List-Unsubscribe": "<https://example.org/unsubscribe>",
    "Auto-Submitted": "auto-generated",
    "X-Auto-Response-Suppress": "OOF, AutoReply",
  });
  assert.equal(contactEmailAddress, "contact@c21downsyndromecare.org");
  assert.equal(donationsEmailAddress, "donations@c21downsyndromecare.org");
  assert.equal(isContactInboundRecipient(["contact@c21downsyndromecare.org"]), true);
  assert.equal(isContactInboundRecipient(["C21 Contact <CONTACT@c21downsyndromecare.org>"]), true);
  assert.equal(isContactInboundRecipient(["contact@c21downsyndromecare.org", "info@c21downsyndromecare.org"]), false);
  for (const address of ["info@c21downsyndromecare.org", "newsletter@c21downsyndromecare.org", "donations@c21downsyndromecare.org"]) {
    assert.equal(isContactInboundRecipient(address), false);
  }
  assert.equal(isContactInboundRecipient(undefined), false);
});

// Reads entries from a stored ZIP so the generated packages can be inspected without extra dependencies.
function unzip(buffer: Buffer): Record<string, string> {
  const files: Record<string, string> = {};
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let offset = buffer.readUInt32LE(end + 16);
  for (let i = 0; i < buffer.readUInt16LE(end + 10); i += 1) {
    const size = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const local = buffer.readUInt32LE(offset + 42);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLength).toString();
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    files[name] = inflateRawSync(buffer.subarray(start, start + size)).toString();
    offset += 46 + nameLength;
  }
  return files;
}

const rows: SubscriberRow[] = [
  { email: "a@x.org", status: "subscribed", subscribed_at: "2026-12-01T10:00:00Z", unsubscribed_at: null, consent: true },
  { email: "b@x.org", status: "unsubscribed", subscribed_at: "2026-11-01T10:00:00Z", unsubscribed_at: "2026-12-05T10:00:00Z", consent: true },
  { email: "=cmd@x.org", status: "subscribed", subscribed_at: "2026-12-02T10:00:00Z", unsubscribed_at: null, consent: false },
];

test("subscriber counts", () => assert.deepEqual(countSubscribers(rows), { active: 2, total: 3, unsubscribed: 1 }));

test("xlsx report has the expected columns, rows, totals and neutralises formulas", () => {
  const files = unzip(buildSubscribersXlsx(rows, new Date("2027-01-01T00:00:00Z")));
  assert.ok(files["[Content_Types].xml"] && files["xl/workbook.xml"] && files["xl/styles.xml"]);
  const list = files["xl/worksheets/sheet2.xml"];
  for (const column of ["Email", "Status", "Subscribed Date", "Unsubscribed Date", "Consent Recorded"]) assert.match(list, new RegExp(`>${column}<`));
  assert.match(list, />a@x\.org</);
  assert.match(list, />2026-12-05</);
  assert.match(list, />&#39;=cmd@x\.org</);
  const summary = files["xl/worksheets/sheet1.xml"];
  assert.match(summary, /Active Subscribers<\/t><\/is><\/c><c r="B5" t="inlineStr" s="0"|Active Subscribers/);
  assert.match(summary, /<v>2<\/v>/); assert.match(summary, /<v>3<\/v>/); assert.match(summary, /<v>1<\/v>/);
  assert.match(summary, /Report date: 2027-01-01/);
});

test("docx report has the foundation header, date, KPIs and subscriber table", () => {
  const files = unzip(buildSubscribersDocx(rows, new Date("2027-01-01T00:00:00Z")));
  const document = files["word/document.xml"];
  assert.match(document, /Chromosome 21 Down Syndrome Care Foundation/);
  assert.match(document, /Report date: 2027-01-01/);
  assert.match(document, /Active Subscribers: 2/); assert.match(document, /Total All-Time: 3/); assert.match(document, /Unsubscribed: 1/);
  assert.match(document, /<w:tbl>/); assert.match(document, /a@x\.org/); assert.match(document, /Consent Recorded/);
});

test("admin newsletter guard rejects anonymous, non-admin and incomplete-MFA callers before running", async () => {
  let ran = 0;
  const handler = async () => { ran += 1; return Response.json({ ok: true }); };
  const call = (session: { user: { id: string }; role: string } | null | "throw", extra: { assuranceOk?: () => Promise<boolean> } = {}) =>
    withNewsletterAdmin({ getSession: async () => { if (session === "throw") throw new Error("x"); return session; }, ...extra }, handler)(new Request("https://site.test/api/admin/newsletter"));
  assert.equal((await call(null)).status, 401);
  assert.equal((await call("throw")).status, 401);
  assert.equal((await call({ user: { id: "u" }, role: "editor" })).status, 403);
  assert.equal((await call({ user: { id: "u" }, role: "admin" }, { assuranceOk: async () => false })).status, 403);
  assert.equal(ran, 0);
  assert.equal((await call({ user: { id: "u" }, role: "owner" }, { assuranceOk: async () => true })).status, 200);
  const cross = await withNewsletterAdmin({ getSession: async () => ({ user: { id: "u" }, role: "admin" }), requireOrigin: true }, handler)(new Request("https://site.test/x", { method: "POST", headers: { origin: "https://evil.test" } }));
  assert.equal(cross.status, 403);
});

test("every /api/admin/newsletter route is wrapped in the admin guard", () => {
  const dirs = readdirSync("app/api/admin/newsletter").filter((name) => name !== "route.ts");
  assert.deepEqual(dirs.sort(), ["export", "send", "signature"]);
  assert.match(readFileSync("app/api/admin/newsletter/route.ts", "utf8"), /withNewsletterAdmin\(\{ getSession: getAdminSession/);
  for (const dir of dirs) assert.match(readFileSync(`app/api/admin/newsletter/${dir}/route.ts`, "utf8"), /export const (GET|POST|PUT) = newsletterAdminRoute\(/);
  assert.match(readFileSync("app/lib/newsletter-admin.server.ts", "utf8"), /getAdminSession/);
  for (const dir of ["send", "signature"]) assert.match(readFileSync(`app/api/admin/newsletter/${dir}/route.ts`, "utf8"), /\}, true\);/);
});

test("health check reports newsletter storage and Resend problems to admins only", async () => {
  const env = { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "a", SUPABASE_SERVICE_ROLE_KEY: "s", RESEND_API_KEY: "re_x", C21_RECEIPT_FROM: "C21 <a@b.org>" };
  const base = (overrides: Partial<HealthDeps>): HealthDeps => ({ env, probe: async () => ({ error: null }), rpcProbe: null, authHealth: async () => true, fetchPage: async () => ({ status: 200, html: "<h1>x</h1>" }), ...overrides });
  const find = async (deps: HealthDeps) => (await runHealthChecks(buildHealthChecks(deps))).checks.find((check) => check.id === "newsletter")!;
  const healthy = await find(base({}));
  assert.equal(healthy.label, "Newsletter & Subscriber System");
  assert.equal(healthy.status, "healthy");
  const missing = await find(base({ probe: async (table) => ({ error: table === "newsletter_subscribers" ? { code: "PGRST205" } : null }) }));
  assert.equal(missing.status, "critical");
  assert.match(missing.actionHint, /migration/);
  assert.equal((await find(base({ env: { ...env, RESEND_API_KEY: "" } }))).status, "degraded");
  assert.equal((await find(base({ probe: null }))).status, "critical");
});
