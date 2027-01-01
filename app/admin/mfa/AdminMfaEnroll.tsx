"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { signOutAdmin } from "../actions";
import { buttonClass } from "@/lib/button-classes";
import { describeMfaError, isValidTotpCode, isWebauthnMfaUnavailable, normaliseTotpCode, WEBAUTHN_UNAVAILABLE_NOTE } from "@/lib/admin-mfa";
import { showSiteError } from "@/lib/site-error";
import { createMfaBrowserClient, usePasskeySupport } from "./browser-client";
import { mfaCard, mfaCode, mfaDivider, mfaError, mfaHint, mfaQr, mfaSecret, mfaStepNumber, mfaSteps } from "./mfa-classes";

type Enrollment = { factorId: string; qr: string; secret: string };
export type MfaPreview = { qr: string; secret: string };

// mode "setup" gates a first-time admin; mode "add" registers a backup device from the security page.
export function AdminMfaEnroll({ mode, preview, webauthnUnavailable = false }: { mode: "setup" | "add"; preview?: MfaPreview; webauthnUnavailable?: boolean }) {
  const router = useRouter();
  const passkeySupported = usePasskeySupport();
  const [enrollment, setEnrollment] = useState<Enrollment | null>(preview ? { factorId: "preview", ...preview } : null);
  const [loadError, setLoadError] = useState(false);
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [status, setStatus] = useState("");
  const [passkeyOff, setPasskeyOff] = useState(webauthnUnavailable);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<"verify" | "passkey" | null>(null);
  const started = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  const report = (context: "totp" | "passkey" | "enroll", error: unknown, fieldId?: string) => {
    const friendly = describeMfaError(error, context);
    setStatus(`${friendly.title}. ${friendly.message}`);
    showSiteError({ ...friendly, fieldId, key: `admin-mfa-enroll-${context}` });
    return friendly;
  };

  useEffect(() => {
    if (preview || started.current) return;
    started.current = true;
    void (async () => {
      const supabase = createMfaBrowserClient();
      if (!supabase) { setLoadError(true); return; }
      // Abandoned, never-verified authenticators would block a fresh setup, so clear them first.
      const { data: existing } = await supabase.auth.mfa.listFactors();
      await Promise.all((existing?.all ?? []).filter((factor) => factor.status === "unverified").map((factor) => supabase.auth.mfa.unenroll({ factorId: factor.id })));
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)} ${crypto.randomUUID().slice(0, 4)}` });
      if (error || !data) { setLoadError(true); report("enroll", error); return; }
      setEnrollment({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    })();
  }, [preview]);

  const copySecret = async () => {
    if (!enrollment) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setStatus("Copy was blocked by your browser. Select the setup key and copy it manually.");
    }
  };

  const verify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!enrollment || busy) return;
    if (!isValidTotpCode(code)) {
      const message = "Enter the 6-digit code shown in your authenticator app.";
      setFieldError(message);
      showSiteError({ title: "Code needed", message, actionHint: "Add the account to your app first, then type the current code.", fieldId: "admin-mfa-enroll-code", key: "admin-mfa-enroll-totp" });
      input.current?.focus();
      return;
    }
    if (preview) return;
    const supabase = createMfaBrowserClient();
    if (!supabase) return void report("totp", new Error("not configured"));
    setBusy("verify"); setFieldError(""); setStatus("Checking your code…");
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: enrollment.factorId, code });
    setBusy(null);
    if (error) {
      setFieldError(report("totp", error, "admin-mfa-enroll-code").message);
      setCode("");
      input.current?.focus();
      return;
    }
    setStatus("Authenticator added. Opening administration…");
    router.refresh();
  };

  const addPasskey = async () => {
    if (busy || preview) return;
    const supabase = createMfaBrowserClient();
    if (!supabase) return void report("passkey", new Error("not configured"));
    setBusy("passkey"); setStatus("Waiting for your fingerprint or passkey…");
    const { error } = await supabase.auth.mfa.webauthn.register({ friendlyName: `Passkey ${new Date().toISOString().slice(0, 10)} ${crypto.randomUUID().slice(0, 4)}` });
    setBusy(null);
    // WebAuthn as a second factor may be switched off in Supabase; that is a calm state, not an error.
    if (error && isWebauthnMfaUnavailable(error)) { setPasskeyOff(true); setStatus(WEBAUTHN_UNAVAILABLE_NOTE); return; }
    if (error) return void report("passkey", error);
    setStatus("Passkey added. Opening administration…");
    router.refresh();
  };

  return <section className={mfaCard} aria-labelledby="admin-mfa-enroll-title">
    <h2 id="admin-mfa-enroll-title" className="mt-0 mb-1 text-2xl">{mode === "setup" ? "Set up an authenticator" : "Add a backup device"}</h2>
    <p className="mt-0 text-(--muted)">{mode === "setup" ? "Administration needs two-step verification. Set up an authenticator app now; you can add a fingerprint or passkey as well." : "Add another authenticator app so you can still sign in if you lose a device."}</p>
    <ol className={mfaSteps}>
      <li className="flex gap-3"><span className={mfaStepNumber} aria-hidden="true">1</span><div className="min-w-0 flex-1">
        <h3 className="m-0 text-base">Scan this QR code</h3>
        <p className={mfaHint}>Use an authenticator app such as Google Authenticator, Microsoft Authenticator or 1Password.</p>
        <div className="mt-3 min-h-[220px]" aria-busy={!enrollment && !loadError}>
          {enrollment
            // eslint-disable-next-line @next/next/no-img-element -- inline SVG data URI from Supabase; next/image adds nothing here
            ? <img src={enrollment.qr} alt="QR code for your authenticator app" width={200} height={200} className={mfaQr} />
            : <p className="m-0 py-16 text-center text-(--muted)" role="status">{loadError ? "The QR code could not be loaded. Refresh the page to try again." : "Preparing your QR code…"}</p>}
        </div>
      </div></li>
      <li className="flex gap-3"><span className={mfaStepNumber} aria-hidden="true">2</span><div className="min-w-0 flex-1">
        <h3 className="m-0 text-base">Or enter the setup key</h3>
        <p className={mfaHint}>Use this if you cannot scan the code.</p>
        <code className={`${mfaSecret} mt-2`} aria-label="Setup key">{enrollment?.secret ?? "…"}</code>
        <button type="button" onClick={copySecret} disabled={!enrollment} className={buttonClass("outline", { small: true, extra: "mt-2 min-h-11! border-(--link-color)!" })}>{copied ? "Copied" : "Copy setup key"}</button>
        <span className="sr-only" role="status" aria-live="polite">{copied ? "Setup key copied to clipboard" : ""}</span>
      </div></li>
      <li className="flex gap-3"><span className={mfaStepNumber} aria-hidden="true">3</span><form onSubmit={verify} noValidate className="min-w-0 flex-1">
        <label htmlFor="admin-mfa-enroll-code" className="block font-bold">Enter the 6-digit code</label>
        <input id="admin-mfa-enroll-code" ref={input} value={code} onChange={(event) => { setCode(normaliseTotpCode(event.target.value)); setFieldError(""); }}
          className={`${mfaCode} mt-1.5`} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} placeholder="000000"
          aria-invalid={fieldError ? true : undefined} aria-describedby={fieldError ? "admin-mfa-enroll-error" : undefined} />
        {fieldError && <p id="admin-mfa-enroll-error" className={mfaError}>{fieldError}</p>}
        <button type="submit" disabled={!enrollment || busy !== null} className={buttonClass("primary", { extra: "mt-3 w-full" })}>{busy === "verify" ? "Verifying…" : "Verify and turn on"}</button>
      </form></li>
    </ol>
    {passkeyOff
      ? <p className="mt-5 mb-0 rounded-md border border-(--line) bg-(--surface-soft) p-3 text-[.95rem] text-(--ink)" data-testid="webauthn-unavailable">{WEBAUTHN_UNAVAILABLE_NOTE}</p>
      : (passkeySupported || preview) && <>
        <div className={mfaDivider} role="separator">or</div>
        <button type="button" onClick={addPasskey} disabled={busy !== null} className={buttonClass("outline", { extra: "w-full border-(--link-color)!" })}><span aria-hidden="true">☝</span>{busy === "passkey" ? "Waiting for your device…" : "Use fingerprint / passkey instead"}</button>
      </>}
    <p className="mt-4 mb-0 min-h-6 text-[.9rem] text-(--muted)" role="status" aria-live="polite">{status}</p>
    {mode === "setup" && <form action={signOutAdmin} className="mt-2"><button type="submit" className="min-h-11 cursor-pointer bg-transparent px-1 text-(--link-color) underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--focus)">Sign out</button></form>}
  </section>;
}
