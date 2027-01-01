import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { createHealthHandler, type HealthReport } from "../app/lib/sitewide-health";
import { isPasskeySignInUnavailable, isWebauthnMfaUnavailable, decideAdminAccess, describeMfaError, hasStrongAdminAuth, readAmrFromAccessToken, PASSKEY_ALREADY_REGISTERED_MESSAGE, PASSKEY_CANCELLED_MESSAGE, PASSKEY_SIGN_IN_CANCELLED_MESSAGE, PASSKEY_DOMAIN_MISMATCH_MESSAGE, isLastFactor, isValidTotpCode, nextMfaView, normaliseTotpCode, resolveAdminAccess, toAdminFactors, type AdminAccessDeps, type AdminFactor } from "../app/lib/admin-mfa";
import { adminPasswordSignInError } from "../app/lib/admin-sign-in";

const totp: AdminFactor = { id: "a", type: "totp", name: "App", createdAt: "2027-01-01T00:00:00Z" };
const passkey: AdminFactor = { id: "b", type: "webauthn", name: "Key", createdAt: "2027-01-01T00:00:00Z" };

const deps = (overrides: Partial<AdminAccessDeps<{ role: string }>> = {}): AdminAccessDeps<{ role: string }> => ({
  activityFresh: true,
  getUser: async () => ({ id: "u1", email: "admin@example.org" }),
  getRole: async () => "owner",
  getLevels: async () => ({ currentLevel: "aal2", nextLevel: "aal2" }),
  listFactors: async () => [totp],
  buildSession: (_user, role) => ({ role }),
  ...overrides,
});

test("guard decisions: only aal2 is allowed; aal1 challenges or enrols", () => {
  assert.equal(decideAdminAccess({ currentLevel: "aal2", nextLevel: "aal2" }), "allow");
  assert.equal(decideAdminAccess({ currentLevel: "aal1", nextLevel: "aal2" }), "challenge");
  assert.equal(decideAdminAccess({ currentLevel: "aal1", nextLevel: "aal1" }), "enroll");
  for (const levels of [null, undefined, {}, { currentLevel: null, nextLevel: "aal2" }, { currentLevel: "aal3", nextLevel: "aal3" }, { currentLevel: "aal1", nextLevel: null }]) {
    assert.equal(decideAdminAccess(levels), "deny");
  }
});

test("resolveAdminAccess grants a session only at aal2", async () => {
  assert.deepEqual(await resolveAdminAccess(deps()), { status: "ok", session: { role: "owner" } });
  const challenge = await resolveAdminAccess(deps({ getLevels: async () => ({ currentLevel: "aal1", nextLevel: "aal2" }), listFactors: async () => [totp, passkey] }));
  assert.deepEqual(challenge, { status: "challenge", email: "admin@example.org", factors: [totp, passkey] });
  assert.deepEqual(await resolveAdminAccess(deps({ getLevels: async () => ({ currentLevel: "aal1", nextLevel: "aal1" }) })), { status: "enroll", email: "admin@example.org" });
});

test("resolveAdminAccess rejects unauthenticated, non-admin, idle and failing sessions", async () => {
  const signedOut = { status: "signed-out" };
  assert.deepEqual(await resolveAdminAccess(deps({ getUser: async () => null })), signedOut);
  assert.deepEqual(await resolveAdminAccess(deps({ getRole: async () => null, getLevels: async () => ({ currentLevel: "aal1", nextLevel: "aal1" }) })), signedOut);
  assert.deepEqual(await resolveAdminAccess(deps({ activityFresh: false })), signedOut);
  assert.deepEqual(await resolveAdminAccess(deps({ getLevels: async () => null })), signedOut);
  assert.deepEqual(await resolveAdminAccess(deps({ getLevels: async () => { throw new Error("boom"); } })), signedOut);
});

test("guard overlaps role and assurance checks and only reads token methods when needed", async () => {
  let releaseRole!: (role: string) => void;
  let levelsStarted = false;
  let amrReads = 0;
  const result = resolveAdminAccess(deps({
    getRole: () => new Promise((resolve) => { releaseRole = resolve; }),
    getLevels: async () => { levelsStarted = true; return { currentLevel: "aal2" }; },
    getAmr: async () => { amrReads++; return []; },
  }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(levelsStarted, true);
  releaseRole("owner");
  assert.equal((await result).status, "ok");
  assert.equal(amrReads, 0);

  const passkey = await resolveAdminAccess(deps({
    getLevels: async () => ({ currentLevel: "aal1", nextLevel: "aal2" }),
    getAmr: async () => { amrReads++; return [{ method: "passkey" }]; },
  }));
  assert.equal(passkey.status, "ok");
  assert.equal(amrReads, 1);
});

test("an aal1 admin never reaches /api/admin handlers", async () => {
  let ran = false;
  const GET = createHealthHandler({
    getSession: async () => { const state = await resolveAdminAccess(deps({ getLevels: async () => ({ currentLevel: "aal1", nextLevel: "aal2" }) })); return state.status === "ok" ? state.session : null; },
    run: async () => { ran = true; return {} as HealthReport; },
  });
  assert.equal((await GET(new Request("https://site.test/api/admin/health"))).status, 401);
  assert.equal(ran, false);
});

test("every admin route, page and Server Action authorises through the aal2 getAdminSession guard", () => {
  const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
  const guard = read("app/lib/admin-auth.ts");
  assert.match(guard, /status === "ok" \? state\.session : null/);
  assert.match(guard, /mfa\.getAuthenticatorAssuranceLevel\(\)/);
  for (const name of readdirSync(join(process.cwd(), "app/api/admin"))) {
    assert.match(read(`app/api/admin/${name}/route.ts`), /getAdminSession/, `api/admin/${name}`);
  }
  for (const file of ["actions", "media-actions", "section-actions", "template-actions", "error-actions"]) {
    assert.match(read(`app/admin/${file}.ts`), /getAdminSession/, file);
  }
  // Admin cancellation shares a donor-facing path, so it must check aal2 itself.
  assert.match(read("app/lib/subscription-cancellation.server.ts"), /decideAdminAccess\(levels\) !== "allow"\) return null/);
  // The fixture route must stay behind the explicit fixture flag.
  assert.match(read("app/admin/layout-check/mfa/page.tsx"), /E2E_ADMIN_FIXTURE !== "1"\) notFound\(\)/);
  assert.ok(!/E2E_ADMIN_FIXTURE/.test(guard));
});

test("MFA view transitions and last-factor protection", () => {
  assert.equal(nextMfaView("challenge", { type: "verified" }), "verified");
  assert.equal(nextMfaView("verified", { type: "factor-removed", remaining: 1 }), "verified");
  assert.equal(nextMfaView("verified", { type: "factor-removed", remaining: 0 }), "enroll");
  assert.equal(nextMfaView("verified", { type: "signed-out" }), "signed-out");
  assert.equal(isLastFactor([totp], "a"), true);
  assert.equal(isLastFactor([totp, passkey], "a"), false);
});

test("factors are limited to verified totp/webauthn and codes are normalised", () => {
  const raw = [
    { id: "1", factor_type: "totp", status: "verified", friendly_name: "  ", created_at: "x" },
    { id: "2", factor_type: "totp", status: "unverified", created_at: "x" },
    { id: "3", factor_type: "phone", status: "verified", created_at: "x" },
    { id: "4", factor_type: "webauthn", status: "verified", friendly_name: "YubiKey", created_at: "x" },
  ];
  assert.deepEqual(toAdminFactors(raw).map((f) => [f.id, f.name]), [["1", "Authenticator app"], ["4", "YubiKey"]]);
  assert.equal(normaliseTotpCode("12 34-56789"), "123456");
  assert.equal(isValidTotpCode("123456"), true);
  assert.equal(isValidTotpCode("12345"), false);
});

test("MFA errors are polite, actionable and never leak provider text", () => {
  const cancelled = describeMfaError({ name: "NotAllowedError", message: "The operation either timed out or was not allowed" }, "passkey");
  assert.match(cancelled.title, /cancelled/i);
  assert.equal(cancelled.message, PASSKEY_CANCELLED_MESSAGE);
  assert.match(describeMfaError({ code: "mfa_webauthn_enroll_not_enabled" }, "enroll").title, /not available/i);
  const invalid = describeMfaError({ code: "mfa_verification_failed", message: "SECRET-internal" }, "totp");
  assert.match(invalid.message, /invalid or has expired/);
  assert.ok(!JSON.stringify(invalid).includes("SECRET"));
  assert.match(describeMfaError(new Error("x"), "remove").title, /not removed/i);
});

test("WebAuthn MFA being switched off is detected as a calm state, other errors are not", () => {
  assert.equal(isWebauthnMfaUnavailable({ code: "mfa_webauthn_enroll_not_enabled" }), true);
  assert.equal(isWebauthnMfaUnavailable({ code: "mfa_webauthn_verify_not_enabled" }), true);
  assert.equal(isWebauthnMfaUnavailable({ code: "mfa_factor_type_disabled" }), true);
  assert.equal(isWebauthnMfaUnavailable({ message: "WebAuthn MFA is not enabled" }), true);
  assert.equal(isWebauthnMfaUnavailable({ name: "NotAllowedError", message: "cancelled" }), false);
  assert.equal(isWebauthnMfaUnavailable({ code: "mfa_verification_failed" }), false);
  assert.equal(isWebauthnMfaUnavailable(null), false);
});

test("passkey sign-in unavailability is distinguished from user cancellation", () => {
  assert.equal(isPasskeySignInUnavailable({ message: "Passkeys are not enabled" }), true);
  assert.equal(isPasskeySignInUnavailable({ code: "passkey_not_enabled" }), true);
  assert.equal(isPasskeySignInUnavailable({ name: "NotAllowedError" }), false);
});

test("sign-in errors are actionable without revealing account existence", () => {
  for (const error of [{ name: "NotAllowedError" }, { code: "ERROR_CEREMONY_ABORTED" }, { message: "timed out" }]) {
    const result = describeMfaError(error, "passkey-sign-in");
    assert.equal(result.message, PASSKEY_SIGN_IN_CANCELLED_MESSAGE);
    assert.doesNotMatch(result.message, /register/i);
  }
  assert.equal(adminPasswordSignInError({ code: "invalid_credentials" }), "The email or password is incorrect. Please try again.");
  assert.equal(adminPasswordSignInError({ code: "unexpected_failure" }), "Sign-in could not be completed. Please try again.");
});

test("passkey sign-in keeps aal2 enforcement and verifies the session server-side", () => {
  const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
  const actions = read("app/admin/actions.ts");
  assert.match(actions, /completePasskeySignIn[^]*auth\.getUser\(\)[^]*admin_roles[^]*markAdminActivity/);
  assert.match(read("app/admin/mfa/AdminPasskeySignIn.tsx"), /signInWithPasskey\(\)/);
  assert.match(read("app/admin/mfa/AdminPasskeyRegister.tsx"), /registerPasskey\(\)/);
  assert.match(read("app/admin/security/page.tsx"), /getAdminSession[^]*AdminPasskeyRegister/);
  // The guard itself is unchanged: a passkey session at aal1 still needs the MFA step.
  assert.equal(decideAdminAccess({ currentLevel: "aal1", nextLevel: "aal2" }), "challenge");
});

test("passkey errors map to specific, sanitised messages", () => {
  assert.equal(describeMfaError({ name: "SecurityError", message: "The relying party ID is not a registrable domain suffix" }, "passkey").message, PASSKEY_DOMAIN_MISMATCH_MESSAGE);
  assert.equal(describeMfaError({ code: "ERROR_INVALID_RP_ID" }, "passkey").message, PASSKEY_DOMAIN_MISMATCH_MESSAGE);
  assert.equal(describeMfaError({ name: "NotAllowedError" }, "passkey").message, PASSKEY_CANCELLED_MESSAGE);
  assert.equal(describeMfaError({ name: "InvalidStateError" }, "passkey").message, PASSKEY_ALREADY_REGISTERED_MESSAGE);
  const other = describeMfaError({ code: "passkey_limit", message: "Too\nmany\u0000 passkeys " + "x".repeat(400) }, "passkey");
  assert.match(other.message, /passkey_limit: Too many passkeys/);
  assert.ok(other.message.length < 260);
  assert.doesNotMatch(other.message, /\n|\u0000/);
});

const amr = (...methods: string[]) => methods.map((method) => ({ method }));
const fakeToken = (claims: object) => `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.y`;
const guard = (levels: AssuranceLevelsArg, role: string | null = "owner") => resolveAdminAccess({
  activityFresh: true, getUser: async () => ({ id: "u1", email: "a@x.org" }), getRole: async () => role,
  getLevels: async () => levels ?? null, listFactors: async () => [], buildSession: (user, r) => ({ user, r }),
});
type AssuranceLevelsArg = Parameters<typeof decideAdminAccess>[0];

test("password-only aal1 is blocked and needs TOTP", async () => {
  const levels = { currentLevel: "aal1", nextLevel: "aal2", currentAuthenticationMethods: amr("password") };
  assert.equal(hasStrongAdminAuth(levels), false);
  assert.equal((await guard(levels)).status, "challenge");
  assert.equal((await guard({ ...levels, nextLevel: "aal1" })).status, "enroll");
});

test("password + TOTP at aal2 is granted", async () => {
  const levels = { currentLevel: "aal2", nextLevel: "aal2", currentAuthenticationMethods: amr("password", "totp") };
  assert.equal(hasStrongAdminAuth(levels), true);
  assert.equal((await guard(levels)).status, "ok");
});

test("passkey sign-in at aal1 is granted without an OTP, via levels or token amr", async () => {
  for (const method of ["passkey", "webauthn"]) {
    const levels = { currentLevel: "aal1", nextLevel: "aal2", currentAuthenticationMethods: amr(method) };
    assert.equal((await guard(levels)).status, "ok");
  }
  const bare = { currentLevel: "aal1", nextLevel: "aal2" };
  assert.equal(decideAdminAccess(bare, readAmrFromAccessToken(fakeToken({ amr: amr("passkey") }))), "allow");
  assert.equal(decideAdminAccess(bare, readAmrFromAccessToken(fakeToken({ amr: amr("password") }))), "challenge");
  assert.deepEqual(readAmrFromAccessToken("garbage"), []);
});

test("unauthenticated, non-admin and unknown-level sessions are rejected even with a passkey", async () => {
  const passkey = { currentLevel: "aal1", nextLevel: "aal1", currentAuthenticationMethods: amr("passkey") };
  assert.equal((await guard(passkey, null)).status, "signed-out");
  assert.equal((await guard(null)).status, "signed-out");
  assert.equal(hasStrongAdminAuth({ currentAuthenticationMethods: amr("passkey") }), false);
  const signedOut = await resolveAdminAccess({
    activityFresh: true, getUser: async () => null, getRole: async () => "owner", getLevels: async () => passkey,
    listFactors: async () => [], buildSession: () => ({}),
  });
  assert.equal(signedOut.status, "signed-out");
});
