// Pure admin multi-factor rules (no DOM, React or Supabase imports) so the server guard and UI state can be unit tested.
export type AuthMethod = { method?: string | null };
export type AssuranceLevels = { currentLevel?: string | null; nextLevel?: string | null; currentAuthenticationMethods?: readonly (AuthMethod | string)[] | null };
export type AdminAccessDecision = "allow" | "challenge" | "enroll" | "deny";

const PASSKEY_METHODS = ["passkey", "webauthn"];

function hasPasskeyMethod(methods: readonly (AuthMethod | string)[] | null | undefined): boolean {
  return (methods ?? []).some((entry) => PASSKEY_METHODS.includes(String(typeof entry === "string" ? entry : entry?.method ?? "").toLowerCase()));
}

// Reads the `amr` claim of a Supabase access token. Only call this with a token already validated by auth.getUser().
export function readAmrFromAccessToken(accessToken: string | null | undefined): AuthMethod[] {
  try {
    const payload = JSON.parse(Buffer.from(String(accessToken).split(".")[1] ?? "", "base64url").toString("utf8")) as { amr?: unknown };
    return Array.isArray(payload.amr) ? payload.amr.filter((entry): entry is AuthMethod => typeof entry === "object" && entry !== null) : [];
  } catch {
    return [];
  }
}

// Strong auth = aal2 (password + verified TOTP/WebAuthn factor) OR a session established with a passkey. Password-only aal1 is never strong.
export function hasStrongAdminAuth(levels: AssuranceLevels | null | undefined, tokenAmr?: readonly AuthMethod[] | null): boolean {
  if (!levels) return false;
  if (levels.currentLevel === "aal2") return true;
  if (levels.currentLevel !== "aal1") return false;
  return hasPasskeyMethod(levels.currentAuthenticationMethods) || hasPasskeyMethod(tokenAmr);
}

// Strong auth reaches admin data. Password-only aal1 with a verified factor must challenge; without one it must enrol.
export function decideAdminAccess(levels: AssuranceLevels | null | undefined, tokenAmr?: readonly AuthMethod[] | null): AdminAccessDecision {
  if (!levels) return "deny";
  if (hasStrongAdminAuth(levels, tokenAmr)) return "allow";
  if (levels.currentLevel !== "aal1") return "deny";
  if (levels.nextLevel === "aal2") return "challenge";
  if (levels.nextLevel === "aal1") return "enroll";
  return "deny";
}

export type AdminFactor = { id: string; type: "totp" | "webauthn"; name: string; createdAt: string };

type RawFactor = { id: string; factor_type: string; status: string; friendly_name?: string | null; created_at: string };

export function toAdminFactors(all: readonly RawFactor[] | null | undefined): AdminFactor[] {
  return (all ?? []).flatMap((factor) => factor.status === "verified" && (factor.factor_type === "totp" || factor.factor_type === "webauthn")
    ? [{ id: factor.id, type: factor.factor_type as AdminFactor["type"], name: factor.friendly_name?.trim() || (factor.factor_type === "totp" ? "Authenticator app" : "Fingerprint / passkey"), createdAt: factor.created_at }]
    : []);
}

export type AdminAccessState<Session> =
  | { status: "signed-out" }
  | { status: "challenge"; email: string; factors: AdminFactor[] }
  | { status: "enroll"; email: string }
  | { status: "ok"; session: Session };

export type AdminAccessDeps<Session> = {
  activityFresh: boolean;
  getUser: () => Promise<{ id: string; email?: string | null } | null>;
  getRole: (userId: string) => Promise<string | null>;
  getLevels: () => Promise<AssuranceLevels | null>;
  getAmr?: () => Promise<readonly AuthMethod[]>;
  listFactors: () => Promise<AdminFactor[]>;
  buildSession: (user: { id: string; email?: string | null }, role: string) => Session;
};

// Single server-side decision used by the /admin pages, Server Actions and /api/admin routes. Any failure is treated as signed out.
export async function resolveAdminAccess<Session>(deps: AdminAccessDeps<Session>): Promise<AdminAccessState<Session>> {
  try {
    if (!deps.activityFresh) return { status: "signed-out" };
    const user = await deps.getUser();
    if (!user) return { status: "signed-out" };
    const [role, levels] = await Promise.all([deps.getRole(user.id), deps.getLevels()]);
    if (!role) return { status: "signed-out" };
    const tokenAmr = levels?.currentLevel === "aal1" && !hasStrongAdminAuth(levels) && deps.getAmr
      ? await deps.getAmr().catch(() => [])
      : [];
    const decision = decideAdminAccess(levels, tokenAmr);
    const email = user.email ?? "Administrator";
    if (decision === "allow") return { status: "ok", session: deps.buildSession(user, role) };
    if (decision === "challenge") return { status: "challenge", email, factors: await deps.listFactors() };
    if (decision === "enroll") return { status: "enroll", email };
    return { status: "signed-out" };
  } catch {
    return { status: "signed-out" };
  }
}

export type MfaView = "challenge" | "enroll" | "verified";
export type MfaEvent = { type: "verified" } | { type: "factor-removed"; remaining: number } | { type: "signed-out" };

// After a factor is removed with none left the session falls back to enrolment; otherwise the admin stays verified.
export function nextMfaView(view: MfaView, event: MfaEvent): MfaView | "signed-out" {
  if (event.type === "signed-out") return "signed-out";
  if (event.type === "verified") return "verified";
  return event.remaining > 0 ? view : "enroll";
}

export function isLastFactor(factors: readonly AdminFactor[], id: string): boolean {
  return factors.length > 0 && factors.every((factor) => factor.id === id);
}

export function isValidTotpCode(value: string): boolean {
  return /^\d{6}$/.test(value);
}

export function normaliseTotpCode(value: string): string {
  return value.replace(/\D/g, "").slice(0, 6);
}

export const PASSKEY_DOMAIN_MISMATCH_MESSAGE = "Passkey domain mismatch — ensure both https://c21downsyndromecare.org and https://www.c21downsyndromecare.org are listed in Supabase Passkey Relying Party Origins.";
export const PASSKEY_CANCELLED_MESSAGE = "Passkey prompt was cancelled or timed out — tap Register a passkey to try again.";
export const PASSKEY_SIGN_IN_CANCELLED_MESSAGE = "Passkey sign-in was cancelled or timed out. Please try again, or sign in with your email and password.";
export const PASSKEY_ALREADY_REGISTERED_MESSAGE = "This device already has a passkey registered for your account.";

export type MfaFriendlyError = { title: string; message: string; actionHint: string };

// Turns Supabase/WebAuthn errors into polite, actionable copy. Never echoes raw provider messages.
// Strips control characters and anything token-like, then truncates, so a provider message is safe to show.
export function sanitizeErrorText(value: unknown, max = 140): string {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\b(eyJ[\w-]{10,}|[A-Za-z0-9_-]{32,})\b/g, "…").replace(/\s+/g, " ").trim().slice(0, max);
}

export function describeMfaError(error: unknown, context: "totp" | "passkey" | "passkey-sign-in" | "enroll" | "remove"): MfaFriendlyError {
  const { code = "", name = "", message = "", cause } = (error ?? {}) as { code?: string; name?: string; message?: string; cause?: { name?: string } };
  const text = `${code} ${name} ${cause?.name ?? ""} ${message}`;
  if (context === "passkey" || context === "passkey-sign-in") {
    if (/SecurityError|ERROR_INVALID_RP_ID|ERROR_INVALID_DOMAIN|relying party|rp ?id|origin/i.test(text)) {
      return { title: "Passkey domain mismatch", message: PASSKEY_DOMAIN_MISMATCH_MESSAGE, actionHint: "" };
    }
    if (/NotAllowedError|ERROR_CEREMONY_ABORTED|AbortError|cancel|timed out/i.test(text)) {
      return { title: "Passkey cancelled", message: context === "passkey-sign-in" ? PASSKEY_SIGN_IN_CANCELLED_MESSAGE : PASSKEY_CANCELLED_MESSAGE, actionHint: "" };
    }
    if (/InvalidStateError|ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED|already registered/i.test(text)) {
      return { title: "Passkey already added", message: PASSKEY_ALREADY_REGISTERED_MESSAGE, actionHint: "Use a different device, or an authenticator app as a backup." };
    }
  }
  if (/webauthn.*(not_enabled|disabled)|mfa_webauthn_(enroll|verify)_not_enabled|not enabled/i.test(text)) {
    return { title: "Passkeys are not available", message: "Fingerprint / passkey sign-in is not switched on for this project.", actionHint: "Use an authenticator app code instead." };
  }
  if (/rate|too many|over_request/i.test(text)) {
    return { title: "Too many attempts", message: "Too many verification attempts were made in a short time.", actionHint: "Wait a minute, then try again." };
  }
  if (context === "totp" && /invalid|expired|mfa_verification|challenge/i.test(text)) {
    return { title: "Code not accepted", message: "That code is invalid or has expired.", actionHint: "Enter the current 6-digit code from your authenticator app. Codes refresh every 30 seconds." };
  }
  if (context === "passkey" || context === "passkey-sign-in") {
    const detail = [sanitizeErrorText(code, 60), sanitizeErrorText(message)].filter(Boolean).join(": ");
    return { title: "Passkey could not be completed", message: detail ? `Supabase reported: ${detail}` : "The passkey request failed without a reason.", actionHint: "Try again, or use your password or authenticator app." };
  }
  if (context === "remove") return { title: "Device not removed", message: "The device could not be removed.", actionHint: "Check your connection and try again." };
  if (context === "enroll") return { title: "Setup failed", message: "The authenticator could not be set up.", actionHint: "Refresh the page and try again." };
  return { title: "Verification failed", message: "Verification could not be completed.", actionHint: "Check your connection and try again." };
}

export const WEBAUTHN_UNAVAILABLE_NOTE = "Authenticator app is active for two-step verification.";

// True when Supabase reports that WebAuthn as a second factor (or the factor type) is switched off. This is a configuration
// state, not a user mistake, so the UI shows a calm note instead of an error banner.
export function isWebauthnMfaUnavailable(error: unknown): boolean {
  const { code = "", message = "" } = (error ?? {}) as { code?: string; message?: string };
  return /mfa_webauthn_(enroll|verify)_not_enabled|mfa_factor_type_disabled/i.test(code)
    || /webauthn.*(not enabled|disabled)|factor type.*(not enabled|disabled)/i.test(message);
}

// True when passkey sign-in (a first factor) is not switched on for the project.
export function isPasskeySignInUnavailable(error: unknown): boolean {
  const { code = "", message = "" } = (error ?? {}) as { code?: string; message?: string };
  return /passkey.*(not_enabled|disabled)|webauthn.*(not_enabled|disabled)/i.test(code)
    || /passkeys?.*(not enabled|disabled)|webauthn.*(not enabled|disabled)/i.test(message);
}
