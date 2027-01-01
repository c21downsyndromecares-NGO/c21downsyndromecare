"use client";

import { useEffect, useId, useRef, useState } from "react";
import { formIntro } from "@/lib/ui-classes";

type TurnstileOptions = {
  sitekey: string;
  action?: string;
  theme: "light" | "dark";
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
  "timeout-callback": () => void;
};

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: TurnstileOptions) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

const scriptSelector = 'script[data-c21-turnstile="true"]';
const currentTheme = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

// Explicit rendering survives App Router client navigation: the script loads once, each mount renders and removes its own widget.
// Tokens are single-use, so bump `resetSignal` after every submission attempt to get a fresh challenge.
export function TurnstileField({ onToken, action, resetSignal = 0, containerId, highlighted = false }: { onToken: (token: string) => void; action?: string; resetSignal?: number; containerId?: string; highlighted?: boolean }) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const id = useId();
  const widget = useRef<string | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const sync = () => setTheme(currentTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!siteKey) return;
    const container = document.getElementById(id);
    const render = () => {
      if (!container || !window.turnstile || widget.current) return;
      widget.current = window.turnstile.render(container, {
        sitekey: siteKey,
        action,
        theme,
        callback: onToken,
        "expired-callback": () => { onToken(""); if (widget.current) window.turnstile?.reset(widget.current); },
        "error-callback": () => { onToken(""); if (widget.current) window.turnstile?.reset(widget.current); },
        "timeout-callback": () => { onToken(""); if (widget.current) window.turnstile?.reset(widget.current); },
      });
      setReady(true);
    };
    let script = document.querySelector<HTMLScriptElement>(scriptSelector);
    if (!script) {
      script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.c21Turnstile = "true";
      document.head.appendChild(script);
    }
    script.addEventListener("load", render);
    render();
    return () => {
      script?.removeEventListener("load", render);
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = undefined;
      onToken("");
    };
  }, [id, onToken, siteKey, action, theme]);

  useEffect(() => {
    if (resetSignal === 0 || !widget.current) return;
    onToken("");
    window.turnstile?.reset(widget.current);
  }, [resetSignal, onToken]);

  if (!siteKey) return <p id={containerId} tabIndex={containerId ? -1 : undefined} className={formIntro}>Spam protection is currently unavailable. Please try again later.</p>;
  return <div id={containerId} tabIndex={containerId ? -1 : undefined} className={`mt-4 min-h-[65px] max-w-full overflow-hidden rounded-md outline-none ${highlighted ? "ring-2 ring-red-700/60 ring-offset-4" : ""}`}><div id={id} aria-label="Spam protection challenge" />{!ready && <span className={formIntro}>Loading spam protection…</span>}</div>;
}
