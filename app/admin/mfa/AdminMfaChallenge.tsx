"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { signOutAdmin } from "../actions";
import { buttonClass } from "@/lib/button-classes";
import { describeMfaError, isValidTotpCode, isWebauthnMfaUnavailable, normaliseTotpCode, WEBAUTHN_UNAVAILABLE_NOTE, type AdminFactor } from "@/lib/admin-mfa";
import { showSiteError } from "@/lib/site-error";
import { createMfaBrowserClient, usePasskeySupport } from "./browser-client";
import { mfaCard, mfaCode, mfaDivider, mfaError, mfaHint } from "./mfa-classes";

export function AdminMfaChallenge({ email, factors, preview = false }: { email: string; factors: AdminFactor[]; preview?: boolean }) {
  const router = useRouter();
  const passkeySupported = usePasskeySupport();
  const totp = factors.find((factor) => factor.type === "totp");
  const passkeys = factors.filter((factor) => factor.type === "webauthn");
  const [passkeyOff, setPasskeyOff] = useState(false);
  const showPasskey = passkeys.length > 0 && !passkeyOff && (passkeySupported || preview);
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState<"totp" | "passkey" | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const focusCode = !showPasskey && Boolean(totp);
  useEffect(() => { if (focusCode) input.current?.focus(); }, [focusCode]);

  const fail = (context: "totp" | "passkey", error: unknown) => {
    const friendly = describeMfaError(error, context);
    setStatus(`${friendly.title}. ${friendly.message}`);
    showSiteError({ ...friendly, fieldId: context === "totp" ? "admin-mfa-code" : undefined, key: `admin-mfa-${context}` });
    return friendly;
  };

  const verifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!totp || busy) return;
    if (!isValidTotpCode(code)) {
      const message = "Enter the 6-digit code from your authenticator app.";
      setFieldError(message);
      showSiteError({ title: "Code needed", message, actionHint: "The code is six digits and refreshes every 30 seconds.", fieldId: "admin-mfa-code", key: "admin-mfa-totp" });
      input.current?.focus();
      return;
    }
    if (preview) return;
    const supabase = createMfaBrowserClient();
    if (!supabase) return void fail("totp", new Error("not configured"));
    setBusy("totp"); setFieldError(""); setStatus("Checking your code…");
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: totp.id, code });
    setBusy(null);
    if (error) {
      setFieldError(fail("totp", error).message);
      setCode("");
      input.current?.focus();
      return;
    }
    setStatus("Verified. Opening administration…");
    router.refresh();
  };

  const authenticateWithPasskey = async () => {
    if (busy || preview) return;
    const supabase = createMfaBrowserClient();
    if (!supabase) return void fail("passkey", new Error("not configured"));
    setBusy("passkey"); setStatus("Waiting for your fingerprint or passkey…");
    const { error } = await supabase.auth.mfa.webauthn.authenticate({ factorId: passkeys[0].id });
    setBusy(null);
    if (error && isWebauthnMfaUnavailable(error) && totp) { setPasskeyOff(true); setStatus(WEBAUTHN_UNAVAILABLE_NOTE); return; }
    if (error) return void fail("passkey", error);
    setStatus("Verified. Opening administration…");
    router.refresh();
  };

  return <section className={mfaCard} aria-labelledby="admin-mfa-title">
    <h2 id="admin-mfa-title" className="mt-0 mb-1 text-2xl">Confirm it&apos;s you</h2>
    <p className="mt-0 text-(--muted)">Signed in as <strong className="[overflow-wrap:anywhere]">{email}</strong>. Confirm with a second step to open administration.</p>
    {showPasskey && <div>
      <button type="button" onClick={authenticateWithPasskey} disabled={busy !== null} className={buttonClass("primary", { extra: "w-full min-h-14!" })}>
        <span aria-hidden="true">☝</span>{busy === "passkey" ? "Waiting for your device…" : "Use fingerprint / passkey"}
      </button>
      <p className={mfaHint}>Recommended on this device. Your device will ask for your fingerprint, face or screen lock.</p>
    </div>}
    {passkeyOff && totp && <p className="mt-3 mb-0 rounded-md border border-(--line) bg-(--surface-soft) p-3 text-[.95rem]" data-testid="webauthn-unavailable">{WEBAUTHN_UNAVAILABLE_NOTE}</p>}
    {showPasskey && totp && <div className={mfaDivider} role="separator">or</div>}
    {totp && <form onSubmit={verifyCode} noValidate>
      <label htmlFor="admin-mfa-code" className="mb-1.5 block font-bold">Authenticator code</label>
      <input id="admin-mfa-code" ref={input} name="code" value={code} onChange={(event) => { setCode(normaliseTotpCode(event.target.value)); setFieldError(""); }}
        className={mfaCode} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} placeholder="000000"
        aria-invalid={fieldError ? true : undefined} aria-describedby={fieldError ? "admin-mfa-code-hint admin-mfa-code-error" : "admin-mfa-code-hint"} />
      <p id="admin-mfa-code-hint" className={mfaHint}>Open your authenticator app and enter the 6-digit code for this account.</p>
      {fieldError && <p id="admin-mfa-code-error" className={mfaError}>{fieldError}</p>}
      <button type="submit" disabled={busy !== null} className={buttonClass(showPasskey ? "outline" : "primary", { extra: "mt-4 w-full border-(--link-color)!" })}>{busy === "totp" ? "Verifying…" : "Verify code"}</button>
    </form>}
    <p className="mt-4 mb-0 min-h-6 text-[.9rem] text-(--muted)" role="status" aria-live="polite">{status}</p>
    <form action={signOutAdmin} className="mt-2"><button type="submit" className="min-h-11 cursor-pointer bg-transparent px-1 text-(--link-color) underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--focus)">Sign out</button></form>
  </section>;
}
