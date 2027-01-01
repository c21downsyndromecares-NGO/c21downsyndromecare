"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { completePasskeySignIn } from "../actions";
import { buttonClass } from "@/lib/button-classes";
import { describeMfaError, isPasskeySignInUnavailable } from "@/lib/admin-mfa";
import { showSiteError } from "@/lib/site-error";
import { createMfaBrowserClient, usePasskeySupport } from "./browser-client";
import { mfaDivider, mfaHint } from "./mfa-classes";

// Primary first-factor sign-in. Two-step verification (aal2) is still required afterwards.
export function AdminPasskeySignIn({ preview = false }: { preview?: boolean }) {
  const router = useRouter();
  const supported = usePasskeySupport();
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [status, setStatus] = useState("");
  if (!(supported || preview)) return null;

  const signIn = async () => {
    if (busy || preview) return;
    const supabase = createMfaBrowserClient();
    if (!supabase) return;
    setBusy(true); setStatus("Waiting for your fingerprint or passkey…");
    const { error } = await supabase.auth.signInWithPasskey();
    if (error) {
      setBusy(false);
      if (isPasskeySignInUnavailable(error)) { setUnavailable(true); setStatus("Passkey sign-in is not switched on yet. Use your email and password."); return; }
      const friendly = describeMfaError(error, "passkey");
      setStatus(`${friendly.title}. ${friendly.message}`);
      showSiteError({ ...friendly, key: "admin-passkey-signin" });
      return;
    }
    const result = await completePasskeySignIn();
    if (result.error || !result.redirectTo) {
      setBusy(false);
      setStatus(result.error ?? "Sign-in could not be completed.");
      showSiteError({ title: "Passkey sign-in failed", message: result.error ?? "Sign-in could not be completed.", actionHint: "Use your email and password instead.", key: "admin-passkey-signin" });
      return;
    }
    setStatus("Signed in. Continuing…");
    router.replace(result.redirectTo);
    router.refresh();
  };

  return <div className="mt-5 w-full">
    {!unavailable && <>
      <button type="button" onClick={signIn} disabled={busy} className={buttonClass("primary", { extra: "w-full min-h-14!" })}><span aria-hidden="true">☝</span>{busy ? "Waiting for your device…" : "Sign in with Passkey / Fingerprint"}</button>
      <p className={mfaHint}>Sign in directly with your fingerprint, face or screen lock—no authenticator code needed.</p>
      <div className={mfaDivider} role="separator">or use your password and an authenticator code</div>
    </>}
    <p className="m-0 min-h-6 text-[.9rem] text-(--muted)" role="status" aria-live="polite">{status}</p>
  </div>;
}
