import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { registerHooks } from "node:module";
import test from "node:test";
import { autoReplyIdempotencyKey } from "../app/lib/inbound-autoreply";

const secret = Buffer.from("inbound-test-signing-secret").toString("base64");
const webhookSecret = `whsec_${secret}`;

async function loadHandler() {
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "server-only") return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url === "data:text/javascript,export%20%7B%7D") return { format: "commonjs", source: "", shortCircuit: true };
      return nextLoad(url, context);
    },
  });
  try {
    return (await import("../app/api/webhooks/resend-inbound/route")).POST;
  } finally {
    hooks.deregister();
  }
}

function request(event: unknown, validSignature = true) {
  const body = JSON.stringify(event);
  const id = "msg_test";
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", Buffer.from(secret, "base64"))
    .update(`${id}.${timestamp}.${body}`).digest("base64");
  return new Request("https://site.test/api/webhooks/resend-inbound", {
    method: "POST",
    headers: { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": `v1,${validSignature ? signature : "invalid"}` },
    body,
  });
}

test("inbound Resend webhook gates forwarding on authenticated recipients", async (t) => {
  const POST = await loadHandler();
  const previousEnv = {
    RESEND_WEBHOOK_SECRET: process.env.RESEND_WEBHOOK_SECRET,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    INBOUND_FORWARD_TO: process.env.INBOUND_FORWARD_TO,
    RESEND_FROM_CONTACT: process.env.RESEND_FROM_CONTACT,
  };
  const previousFetch = globalThis.fetch;
  const previousInfo = console.info;
  const logs: unknown[][] = [];
  const calls: { url: string; init?: RequestInit }[] = [];
  let receivedEmail: Record<string, unknown> = { from: "Sender <sender@example.test>", subject: "Hello", text: "Message", headers: {} };
  let sendStatus = 200;
  let sendResponse: Record<string, unknown> = { id: "forwarded" };
  process.env.RESEND_WEBHOOK_SECRET = webhookSecret;
  process.env.RESEND_API_KEY = "re_test";
  process.env.INBOUND_FORWARD_TO = "inbox@example.test";
  process.env.RESEND_FROM_CONTACT = "Contact <contact@c21downsyndromecare.org>";
  console.info = (...args: unknown[]) => { logs.push(args); };
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.startsWith("https://api.resend.com/emails/receiving/")) {
      return Response.json(receivedEmail);
    }
    return Response.json(sendResponse, { status: sendStatus });
  };
  try {
    await t.test("rejects invalid signatures before recipient handling", async () => {
      const event = { type: "email.received", data: { email_id: "one", to: ["info@c21downsyndromecare.org"] } };
      assert.equal((await POST(request(event, false))).status, 401);
      assert.deepEqual(calls, []);
      assert.deepEqual(logs, []);
    });

    await t.test("drops missing and deceptive recipients without fetching or replying", async () => {
      delete process.env.RESEND_API_KEY;
      delete process.env.INBOUND_FORWARD_TO;
      const recipients: unknown[] = [
        ["contact@c21downsyndromecare.org.evil.test"],
        ["contact@c21downsyndromecare.org <outside@example.test>"],
        undefined,
        [null, 42, {}],
      ];
      for (const to of recipients) {
        const response = await POST(request({ type: "email.received", data: { email_id: "private-id", to } }));
        assert.equal(response.status, 200);
      }
      assert.deepEqual(calls, []);
      assert.deepEqual(logs, recipients.map(() => ["resend_inbound_dropped_non_contact"]));
      process.env.RESEND_API_KEY = "re_test";
      process.env.INBOUND_FORWARD_TO = "inbox@example.test";
    });

    await t.test("ignores other event types without fetching", async () => {
      assert.equal((await POST(request({ type: "email.sent", data: { email_id: "one", to: ["contact@c21downsyndromecare.org"] } }))).status, 200);
      assert.deepEqual(calls, []);
    });

    await t.test("forwards normalized contact recipients and preserves replay idempotency", async () => {
      const events = [
        { type: "email.received", data: { email_id: "same-id", to: ["Contact Team < CONTACT@C21DOWNSYNDROMECARE.ORG >"] } },
        { type: "email.received", data: { email_id: "same-id", to: "info@c21downsyndromecare.org, contact@c21downsyndromecare.org" } },
        { type: "email.received", data: { email_id: "same-id", to: ["donations@c21downsyndromecare.org"], received_for: " CONTACT@c21downsyndromecare.org " } },
        { type: "email.received", data: { email_id: "same-id", received_for: ["newsletter@c21downsyndromecare.org", "contact@c21downsyndromecare.org"] } },
      ];
      for (const event of events) assert.equal((await POST(request(event))).status, 200);
      assert.equal(calls.length, events.length * 2);
      for (let i = 0; i < calls.length; i += 2) {
        assert.equal(calls[i].url, "https://api.resend.com/emails/receiving/same-id");
        assert.equal(calls[i + 1].url, "https://api.resend.com/emails");
        assert.equal(new Headers(calls[i + 1].init?.headers).get("Idempotency-Key"), "c21-inbound-same-id");
        const body = JSON.parse(String(calls[i + 1].init?.body)) as { from: string; to: string[]; reply_to: string; headers: Record<string, string> };
        assert.equal(body.from, "Contact <contact@c21downsyndromecare.org>");
        assert.deepEqual(body.to, ["inbox@example.test"]);
        assert.equal(body.reply_to, "sender@example.test");
        assert.equal(body.headers["Auto-Submitted"], "auto-generated");
        assert.equal(body.headers["X-Auto-Response-Suppress"], "OOF, AutoReply");
      }
    });

    await t.test("sends a loop-safe notice from each unmonitored address", async () => {
      delete process.env.INBOUND_FORWARD_TO;
      for (const address of ["info", "newsletter", "donations"]) {
        calls.length = 0;
        const mailbox = `${address}@c21downsyndromecare.org`;
        receivedEmail = { from: "Visitor <Visitor@Example.test>", subject: "A question", headers: { "Auto-Submitted": "no", "Return-Path": "<visitor@example.test>" }, message_id: "<message@example.test>" };
        const response = await POST(request({ type: "email.received", data: { email_id: address, received_for: [mailbox.toUpperCase()] } }));
        assert.equal(response.status, 200);
        assert.equal(calls.length, 2);
        const sent = calls[1];
        assert.equal(sent.url, "https://api.resend.com/emails");
        const body = JSON.parse(String(sent.init?.body));
        assert.match(body.from, new RegExp(`<${mailbox}>$`));
        assert.deepEqual(body.to, ["visitor@example.test"]);
        assert.equal(body.reply_to, "contact@c21downsyndromecare.org");
        assert.equal(body.headers["Auto-Submitted"], "auto-replied");
        assert.equal(body.headers["X-Auto-Response-Suppress"], "All");
        assert.equal(body.headers["In-Reply-To"], "<message@example.test>");
        assert.equal(body.headers.References, "<message@example.test>");
        assert.match(body.text, new RegExp(`${mailbox} is an automated, unmonitored mailbox`));
        assert.match(body.text, /contact@c21downsyndromecare\.org/);
        assert.match(body.html, /mailto:contact@c21downsyndromecare\.org/);
      }
      process.env.INBOUND_FORWARD_TO = "inbox@example.test";
    });

    await t.test("suppresses automated, unsafe and malformed messages before sending", async () => {
      const base = { from: "visitor@example.test", subject: "Hello", headers: {} };
      const blocked = [
        { headers: { "AUTO-SUBMITTED": "AUTO-REPLIED" } },
        { headers: { "Auto-Submitted": "" } },
        { headers: { Precedence: "Bulk" } },
        { headers: { Precedence: "junk" } },
        { headers: { Precedence: "list" } },
        { headers: { "List-Id": "example" } },
        { headers: { "List-Unsubscribe": "<mailto:list@example.test>" } },
        { headers: { "Return-Path": "<>" } },
        { headers: { "Return-Path": "<MAILER-DAEMON@example.test>" } },
        { headers: { "Return-Path": "postmaster@example.test" } },
        { headers: null },
        { from: "Mailer-Daemon@example.test" },
        { from: "postmaster@example.test" },
        { from: "Team <member@c21downsyndromecare.org>" },
        { from: "" },
        { from: "invalid" },
        ...["Automatic reply: hello", "Auto: hello", "Out of Office", "Undeliverable: hello", "Delivery Status Notification (Failure)"].map((subject) => ({ subject })),
      ];
      for (const override of blocked) {
        calls.length = 0;
        receivedEmail = { ...base, ...override };
        assert.equal((await POST(request({ type: "email.received", data: { email_id: "blocked", to: ["info@c21downsyndromecare.org"] } }))).status, 200);
        assert.equal(calls.length, 1, JSON.stringify(override));
        assert.match(calls[0].url, /\/receiving\/blocked$/);
      }
    });

    await t.test("only includes safe incoming message identifiers in threading headers", async () => {
      for (const [messageId, expected] of [["msg_123", "msg_123"], ["<id@example.test>", "<id@example.test>"], ["id\r\nBcc: other@example.test", undefined]] as const) {
        calls.length = 0;
        receivedEmail = { from: "visitor@example.test", subject: "Hello", headers: {}, message_id: messageId };
        assert.equal((await POST(request({ type: "email.received", data: { email_id: "one", to: ["info@c21downsyndromecare.org"] } }))).status, 200);
        const body = JSON.parse(String(calls[1].init?.body));
        assert.equal(body.headers["In-Reply-To"], expected);
        assert.equal(body.headers.References, expected);
      }
    });

    await t.test("uses one UTC-day sender key and handles distinct-payload duplicates", async () => {
      calls.length = 0;
      receivedEmail = { from: "VISITOR@example.test", subject: "Hello", headers: {}, message_id: "<one@example.test>" };
      sendStatus = 200;
      const event = { type: "email.received", data: { email_id: "one", to: ["info@c21downsyndromecare.org"] } };
      assert.equal((await POST(request(event))).status, 200);
      const firstKey = new Headers(calls[1].init?.headers).get("Idempotency-Key");
      sendStatus = 409;
      sendResponse = { name: "invalid_idempotent_request" };
      receivedEmail = { ...receivedEmail, message_id: "<two@example.test>" };
      assert.equal((await POST(request({ ...event, data: { ...event.data, email_id: "two", to: ["donations@c21downsyndromecare.org"] } }))).status, 200);
      assert.equal(new Headers(calls[3].init?.headers).get("Idempotency-Key"), firstKey);
      assert.equal(firstKey, autoReplyIdempotencyKey("visitor@example.test", new Date()));
      assert.notEqual(autoReplyIdempotencyKey("visitor@example.test", new Date("2027-01-02T23:59:59Z")), autoReplyIdempotencyKey("visitor@example.test", new Date("2027-01-03T00:00:00Z")));
      sendResponse = { name: "concurrent_idempotent_requests" };
      assert.equal((await POST(request(event))).status, 502);
      sendStatus = 500;
      sendResponse = { name: "api_error" };
      assert.equal((await POST(request(event))).status, 502);
      sendStatus = 200;
      sendResponse = { id: "forwarded" };
    });
  } finally {
    globalThis.fetch = previousFetch;
    console.info = previousInfo;
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
