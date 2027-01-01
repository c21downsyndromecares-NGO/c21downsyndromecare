"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { buttonClass } from "@/lib/button-classes";
import { describeMfaError, isLastFactor, type AdminFactor } from "@/lib/admin-mfa";
import { showSiteError } from "@/lib/site-error";
import { createMfaBrowserClient } from "./browser-client";
import { mfaCard, mfaHint } from "./mfa-classes";

export function AdminFactorManager({ factors, preview = false }: { factors: AdminFactor[]; preview?: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  const remove = async (factor: AdminFactor) => {
    if (busy || preview) return;
    const supabase = createMfaBrowserClient();
    if (!supabase) return;
    setBusy(true); setStatus(`Removing ${factor.name}…`);
    const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
    setBusy(false);
    if (error) {
      const friendly = describeMfaError(error, "remove");
      setStatus(`${friendly.title}. ${friendly.message}`);
      showSiteError({ ...friendly, key: "admin-mfa-remove" });
      return;
    }
    setPending(null);
    setStatus(`${factor.name} removed.`);
    router.refresh();
  };

  return <section className={mfaCard} aria-labelledby="admin-factors-title">
    <h2 id="admin-factors-title" className="mt-0 mb-1 text-xl">Your verification devices</h2>
    <p className={`${mfaHint} mb-4`}>{factors.length} device{factors.length === 1 ? "" : "s"} can confirm your sign-in. Keep at least two so you are not locked out.</p>
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {factors.map((factor) => {
        const last = isLastFactor(factors, factor.id);
        return <li key={factor.id} className="rounded-lg border border-(--line) p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0"><strong className="[overflow-wrap:anywhere]">{factor.name}</strong>
              <p className={mfaHint}>{factor.type === "webauthn" ? "Fingerprint / passkey" : "Authenticator app"} · added {new Date(factor.createdAt).toLocaleDateString("en-GB")}</p></div>
            <button type="button" onClick={() => setPending(pending === factor.id ? null : factor.id)} aria-expanded={pending === factor.id} aria-controls={`remove-${factor.id}`} className={buttonClass("outline", { small: true, extra: "min-h-11! border-(--link-color)!" })}>Remove</button>
          </div>
          {pending === factor.id && <div id={`remove-${factor.id}`} className="mt-3 rounded-md border border-amber-600 bg-(--surface-soft) p-3" role="group" aria-label={`Confirm removing ${factor.name}`}>
            <p className="m-0 font-semibold">{last ? "This is your only verification device." : `Remove ${factor.name}?`}</p>
            <p className={mfaHint}>{last ? "If you remove it you will be asked to set up a new device straight away, and you cannot use administration until you do." : "You will no longer be able to use it to sign in."}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => remove(factor)} disabled={busy} className={buttonClass("primary", { small: true, extra: "min-h-11! border-(--link-color)!" })}>{busy ? "Removing…" : last ? "Remove and set up a new device" : "Yes, remove"}</button>
              <button type="button" onClick={() => setPending(null)} disabled={busy} className={buttonClass("outline", { small: true, extra: "min-h-11! border-(--link-color)!" })}>Keep it</button>
            </div>
          </div>}
        </li>;
      })}
    </ul>
    <p className="mt-3 mb-0 min-h-6 text-[.9rem] text-(--muted)" role="status" aria-live="polite">{status}</p>
  </section>;
}
