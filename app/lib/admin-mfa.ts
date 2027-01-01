// Pure admin multi-factor rules (no DOM, React or Supabase imports) so the server guard and UI state can be unit tested.
export type AssuranceLevels = { currentLevel?: string | null; nextLevel?: string | null };
export type AdminAccessDecision = "allow" | "challenge" | "enroll" | "deny";

// aal2 is the only level that reaches admin data. aal1 with a verified factor must challenge; aal1 without one must enrol.
export function decideAdminAccess(levels: AssuranceLevels | null | undefined): AdminAccessDecision {
  if (!levels) return "deny";
  if (levels.currentLevel === "aal2") return "allow";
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
  listFactors: () => Promise<AdminFactor[]>;
  buildSession: (user: { id: string; email?: string | null }, role: string) => Session;
};

// Single server-side decision used by the /admin pages, Server Actions and /api/admin routes. Any failure is treated as signed out.
export async function resolveAdminAccess<Session>(deps: AdminAccessDeps<Session>): Promise<AdminAccessState<Session>> {
  try {
    if (!deps.activityFresh) return { status: "signed-out" };
    const user = await deps.getUser();
    if (!user) return { status: "signed-out" };
    const role = await deps.getRole(user.id);
    if (!role) return { status: "signed-out" };
    const decision = decideAdminAccess(await deps.getLevels());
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

export type MfaFriendlyError = { title: string; message: string; actionHint: string };

// Turns Supabase/WebAuthn errors into polite, actionable copy. Never echoes raw provider messages.
export function describeMfaError(error: unknown, context: "totp" | "passkey" | "enroll" | "remove"): MfaFriendlyError {
  const { code = "", name = "", message = "" } = (error ?? {}) as { code?: string; name?: string; message?: string };
  const text = `${code} ${name} ${message}`;
  if (context === "passkey" && (/NotAllowedError|ERROR_CEREMONY_ABORTED|AbortError|cancel/i.test(text))) {
    return { title: "Passkey cancelled", message: "The fingerprint or passkey prompt was cancelled or timed out.", actionHint: "Try again, or use your authenticator app code instead." };
  }
  if (/webauthn.*(not_enabled|disabled)|mfa_webauthn_(enroll|verify)_not_enabled|not enabled/i.test(text)) {
    return { title: "Passkeys are not available", message: "Fingerprint / passkey sign-in is not switched on for this project.", actionHint: "Use an authenticator app code instead." };
  }
  if (/ERROR_AUTHENTICATOR|InvalidStateError|already registered/i.test(text)) {
    return { title: "Passkey already added", message: "This device already has a passkey registered for your account.", actionHint: "Use a different device or an authenticator app as a backup." };
  }
  if (/rate|too many|over_request/i.test(text)) {
    return { title: "Too many attempts", message: "Too many verification attempts were made in a short time.", actionHint: "Wait a minute, then try again." };
  }
  if (context === "totp" && /invalid|expired|mfa_verification|challenge/i.test(text)) {
    return { title: "Code not accepted", message: "That code is invalid or has expired.", actionHint: "Enter the current 6-digit code from your authenticator app. Codes refresh every 30 seconds." };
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
