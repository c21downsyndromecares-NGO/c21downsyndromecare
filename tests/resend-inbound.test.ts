import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { registerHooks } from "node:module";
import test from "node:test";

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
  };
  const previousFetch = globalThis.fetch;
  const previousInfo = console.info;
  const logs: unknown[][] = [];
  const calls: { url: string; init?: RequestInit }[] = [];
  process.env.RESEND_WEBHOOK_SECRET = webhookSecret;
  process.env.RESEND_API_KEY = "re_test";
  process.env.INBOUND_FORWARD_TO = "inbox@example.test";
  console.info = (...args: unknown[]) => { logs.push(args); };
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.startsWith("https://api.resend.com/emails/receiving/")) {
      return Response.json({ from: "Sender <sender@example.test>", subject: "Hello", text: "Message" });
    }
    return Response.json({ id: "forwarded" });
  };
  try {
    await t.test("rejects invalid signatures before recipient handling", async () => {
      const event = { type: "email.received", data: { email_id: "one", to: ["info@c21downsyndromecare.org"] } };
      assert.equal((await POST(request(event, false))).status, 401);
      assert.deepEqual(calls, []);
      assert.deepEqual(logs, []);
    });

    await t.test("drops restricted, missing and deceptive recipients without fetching or replying", async () => {
      delete process.env.RESEND_API_KEY;
      delete process.env.INBOUND_FORWARD_TO;
      const recipients: unknown[] = [
        ["info@c21downsyndromecare.org"],
        ["newsletter@c21downsyndromecare.org"],
        ["donations@c21downsyndromecare.org"],
        ["info@c21downsyndromecare.org", "newsletter@c21downsyndromecare.org", "donations@c21downsyndromecare.org"],
        ["contact@c21downsyndromecare.org.evil.test"],
        ["contact@c21downsyndromecare.org <info@c21downsyndromecare.org>"],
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
        const body = JSON.parse(String(calls[i + 1].init?.body)) as { to: string[]; reply_to: string };
        assert.deepEqual(body.to, ["inbox@example.test"]);
        assert.equal(body.reply_to, "sender@example.test");
      }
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
