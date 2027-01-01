"use client";

import { useState } from "react";
import { buttonClass } from "@/lib/button-classes";
import { describeMfaError, isPasskeySignInUnavailable } from "@/lib/admin-mfa";
import { showSiteError } from "@/lib/site-error";
import { createMfaBrowserClient, usePasskeySupport } from "./browser-client";
import { mfaCard, mfaHint } from "./mfa-classes";

// Registers a sign-in passkey for the verified (aal2) admin so future logins can start with a fingerprint.
export function AdminPasskeyRegister({ preview = false }: { preview?: boolean }) {
  const supported = usePasskeySupport();
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [status, setStatus] = useState("");

  const register = async () => {
    if (busy || preview) return;
    const supabase = createMfaBrowserClient();
    if (!supabase) return;
    setBusy(true); setStatus("Waiting for your fingerprint or passkey…");
    const { error } = await supabase.auth.registerPasskey();
    setBusy(false);
    if (!error) { setStatus("Passkey saved. You can now use “Sign in with Passkey / Fingerprint” on this device."); return; }
    if (isPasskeySignInUnavailable(error)) { setUnavailable(true); setStatus("Passkey sign-in is not switched on for this project yet."); return; }
    const friendly = describeMfaError(error, "passkey");
    setStatus(`${friendly.title}. ${friendly.message}`);
    showSiteError({ ...friendly, key: "admin-passkey-register" });
  };

  return <section className={mfaCard} aria-labelledby="admin-passkey-title">
    <h2 id="admin-passkey-title" className="mt-0 mb-1 text-xl">Passkey for faster sign-in</h2>
    <p className={`${mfaHint} mb-4`}>Save a fingerprint, face or screen-lock passkey on this device to sign in without typing your password. Sign in directly with your fingerprint, face or screen lock without needing an authenticator code.</p>
    {(supported || preview) && !unavailable
      ? <button type="button" onClick={register} disabled={busy} className={buttonClass("outline", { extra: "w-full border-(--link-color)!" })}><span aria-hidden="true">☝</span>{busy ? "Waiting for your device…" : "Register a passkey"}</button>
      : <p className={mfaHint}>{unavailable ? "Passkey sign-in is not switched on for this project yet." : "This browser or connection does not support passkeys."}</p>}
    <p className="mt-3 mb-0 min-h-6 text-[.9rem] text-(--muted)" role="status" aria-live="polite">{status}</p>
  </section>;
}
