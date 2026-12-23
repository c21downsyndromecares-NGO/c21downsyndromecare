import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { donationAmountIsValid, safeEquals, verifyPaystackSignature } from "../app/lib/security";
import { allowRequest, clientAddress } from "../app/lib/rate-limit";
import { verifyTurnstile } from "../app/lib/turnstile";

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
