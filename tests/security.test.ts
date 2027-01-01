import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { registerHooks } from "node:module";
import test from "node:test";
import { donationAmountIsValid, safeEquals, verifyPaystackSignature } from "../app/lib/security";
import { allowRequest, clientAddress } from "../app/lib/rate-limit";

async function loadTurnstile() {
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
    return await import("../app/lib/turnstile");
  } finally {
    hooks.deregister();
  }
}

test("Paystack raw-body HMAC accepts only the exact signed payload", () => {
  const secret = "test-only-secret";
  const body = '{"event":"charge.success","data":{"reference":"c21_test"}}';
  const signature = createHmac("sha512", secret).update(body, "utf8").digest("hex");
  assert.equal(verifyPaystackSignature(body, signature, secret), true);
  assert.equal(verifyPaystackSignature(`${body} `, signature, secret), false);
  assert.equal(verifyPaystackSignature(body, null, secret), false);
  assert.equal(verifyPaystackSignature(body, "invalid", secret), false);
});

test("donation amounts are safe whole NGN units within configured bounds", () => {
  assert.equal(donationAmountIsValid(100), true);
  assert.equal(donationAmountIsValid(5_000), true);
  assert.equal(donationAmountIsValid(99), false);
  assert.equal(donationAmountIsValid(100.5), false);
  assert.equal(donationAmountIsValid(Number.MAX_SAFE_INTEGER + 1), false);
  assert.equal(donationAmountIsValid(100_000_001), false);
});

test("constant-time comparisons reject different lengths and values", () => {
  assert.equal(safeEquals("secret", "secret"), true);
  assert.equal(safeEquals("secret", "secrets"), false);
  assert.equal(safeEquals("secret", "Secret"), false);
});

test("rate limiter enforces a window and resets after expiry", () => {
  const key = `unit-test-${Date.now()}`;
  assert.equal(allowRequest(key, 2, 100, 1_000), true);
  assert.equal(allowRequest(key, 2, 100, 1_001), true);
  assert.equal(allowRequest(key, 2, 100, 1_002), false);
  assert.equal(allowRequest(key, 2, 100, 1_101), true);
});

test("rate limiter ignores an untrusted forwarded-for value", () => {
  const headers = new Headers({ "x-forwarded-for": "198.51.100.7" });
  assert.equal(clientAddress(headers), "unknown");
  headers.set("x-nf-client-connection-ip", "203.0.113.9");
  assert.equal(clientAddress(headers), "203.0.113.9");
});

test("Turnstile rejects missing credentials or token", async () => {
  const { verifyTurnstile } = await loadTurnstile();
  const previousSecret = process.env.TURNSTILE_SECRET_KEY;
  delete process.env.TURNSTILE_SECRET_KEY;
  try {
    assert.equal(await verifyTurnstile("", null), false);
    assert.equal(await verifyTurnstile("some-token", null), false);
  } finally {
    if (previousSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = previousSecret;
  }
});

test("admin idle policy expires stale activity and only resumes safe, recent admin paths", async () => {
  const { isActivityFresh, safeAdminPath, resumePath, encodeResume, ADMIN_IDLE_LIMIT_MS, ADMIN_RESUME_WINDOW_MS } = await import("../app/lib/admin-session-policy");
  const now = 1_800_000_000_000;
  assert.equal(isActivityFresh(String(now - 1000), now), true);
  assert.equal(isActivityFresh(String(now - ADMIN_IDLE_LIMIT_MS), now), false);
  assert.equal(isActivityFresh(undefined, now), false);
  assert.equal(safeAdminPath("/admin/sections?route=/about"), "/admin/sections?route=/about");
  for (const bad of ["//evil.com", "https://evil.com", "/administrator", "/admin\\evil", "/"]) assert.equal(safeAdminPath(bad), null, bad);
  assert.equal(resumePath(encodeResume("/admin/media", now - 60_000), now), "/admin/media");
  assert.equal(resumePath(encodeResume("/admin/media", now - ADMIN_RESUME_WINDOW_MS), now), null);
  assert.equal(resumePath("not json", now), null);
});

function withTurnstileEnv<T>(env: Record<string, string | undefined>, run: () => Promise<T>) {
  const keys = ["TURNSTILE_SECRET_KEY", "NEXT_PUBLIC_SITE_URL", "TURNSTILE_ALLOWED_HOSTNAMES"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const key of keys) { if (env[key] === undefined) delete process.env[key]; else process.env[key] = env[key]; }
  return run().finally(() => { for (const key of keys) { if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key]; } });
}
const siteverify = (payload: object, ok = true, calls: URLSearchParams[] = []) => (async (_url: unknown, init?: RequestInit) => {
  calls.push(init?.body as URLSearchParams);
  return new Response(JSON.stringify(payload), { status: ok ? 200 : 500 });
}) as typeof fetch;

test("Turnstile siteverify validates success, hostname and action, and fails closed", async () => {
  const { verifyTurnstileToken } = await loadTurnstile();
  await withTurnstileEnv({ TURNSTILE_SECRET_KEY: "secret", NEXT_PUBLIC_SITE_URL: "https://c21.example.org" }, async () => {
    const calls: URLSearchParams[] = [];
    const good = { success: true, hostname: "c21.example.org", action: "donate" };
    assert.deepEqual(await verifyTurnstileToken("t", "203.0.113.9", { action: "donate", fetchImpl: siteverify(good, true, calls) }), { ok: true, code: "ok" });
    assert.equal(calls[0].get("secret"), "secret");
    assert.equal(calls[0].get("response"), "t");
    assert.equal(calls[0].get("remoteip"), "203.0.113.9");
    assert.equal((await verifyTurnstileToken("t", null, { action: "form", fetchImpl: siteverify(good) })).code, "action");
    assert.equal((await verifyTurnstileToken("t", null, { fetchImpl: siteverify({ ...good, hostname: "evil.example" }) })).code, "hostname");
    assert.equal((await verifyTurnstileToken("t", null, { fetchImpl: siteverify({ success: false, "error-codes": ["timeout-or-duplicate"] }) })).code, "rejected");
    assert.equal((await verifyTurnstileToken("t", null, { fetchImpl: siteverify({}, false) })).code, "unavailable");
    assert.equal((await verifyTurnstileToken("t", null, { fetchImpl: (async () => { throw new Error("network"); }) as typeof fetch })).code, "unavailable");
    assert.equal((await verifyTurnstileToken("", null, { fetchImpl: siteverify(good) })).code, "missing-token");
  });
});

test("Turnstile reports a missing secret distinctly and honours extra allowed hostnames", async () => {
  const { verifyTurnstileToken } = await loadTurnstile();
  await withTurnstileEnv({ NEXT_PUBLIC_SITE_URL: "https://c21.example.org" }, async () => {
    assert.equal((await verifyTurnstileToken("t", null)).code, "not-configured");
  });
  await withTurnstileEnv({ TURNSTILE_SECRET_KEY: "secret", NEXT_PUBLIC_SITE_URL: "https://c21.example.org", TURNSTILE_ALLOWED_HOSTNAMES: "preview.example.org" }, async () => {
    assert.equal((await verifyTurnstileToken("t", null, { fetchImpl: siteverify({ success: true, hostname: "preview.example.org" }) })).ok, true);
  });
});

test("the legacy lowercase 'Down Syndrome care' brand string is gone from source and content", async () => {
  const { execFileSync } = await import("node:child_process");
  let found = "";
  try { found = execFileSync("git", ["grep", "-n", "-I", "Down Syndrome care", "--", "app", "public", "supabase", "README.md"], { encoding: "utf8" }).trim(); } catch { /* git grep exits 1 when nothing matches */ }
  assert.equal(found, "");
});
