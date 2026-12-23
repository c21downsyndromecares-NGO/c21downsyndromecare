"use client";

import { useEffect, useId, useState } from "react";
import { formIntro } from "@/lib/ui-classes";

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: { sitekey: string; callback: (token: string) => void; "expired-callback": () => void; "error-callback": () => void }) => string;
      remove: (widgetId: string) => void;
    };
  }
}

export function TurnstileField({ onToken }: { onToken: (token: string) => void }) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const id = useId();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!siteKey) return;
    let widgetId: string | undefined;
    const container = document.getElementById(id);
    const render = () => {
      if (!container || !window.turnstile || widgetId) return;
      widgetId = window.turnstile.render(container, {
        sitekey: siteKey,
        callback: onToken,
        "expired-callback": () => onToken(""),
        "error-callback": () => onToken(""),
      });
      setReady(true);
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-c21-turnstile="true"]');
    if (existing) {
      existing.addEventListener("load", render);
      render();
    } else {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.c21Turnstile = "true";
      script.addEventListener("load", render);
      document.head.appendChild(script);
    }
    return () => {
      if (widgetId) window.turnstile?.remove(widgetId);
      existing?.removeEventListener("load", render);
    };
  }, [id, onToken, siteKey]);
  if (!siteKey) return <p className={formIntro}>Turnstile is not configured. Submissions are unavailable until spam protection is enabled.</p>;
  return <div className="turnstile-field"><div id={id} aria-label="Spam protection challenge" />{!ready && <span className={formIntro}>Loading spam protection…</span>}</div>;
}
