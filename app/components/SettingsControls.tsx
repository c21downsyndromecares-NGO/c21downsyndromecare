"use client";

import Link from "next/link";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  parsePrivacyPreferences,
  resolveTheme,
  shouldLoadTawk,
  type FontScale,
  type ThemeMode,
} from "@/lib/preferences";
import { buttonClass } from "@/lib/button-classes";
import { floatingControl, floatingControls, preferenceOptions, privacyActions, privacyBackdrop, privacyChoice, privacyModal, privacySettingsTrigger, settingsFeedback, settingsLinks, settingsPopover } from "@/lib/page-classes";

const fontScales: FontScale[] = ["100%", "112.5%", "125%"];
const themeModes: ThemeMode[] = ["light", "dark", "system"];
const preferenceChangeEvent = "c21:preference-change";

function subscribePreferences(callback: () => void) {
  window.addEventListener(preferenceChangeEvent, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(preferenceChangeEvent, callback);
    window.removeEventListener("storage", callback);
  };
}

function readPreference(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

function currentTheme(): ThemeMode {
  const value = readPreference("c21-theme");
  return value === "light" || value === "dark" ? value : "system";
}

function currentFontScale(): FontScale {
  const value = readPreference("c21-font-scale");
  return value === "112.5%" || value === "125%" ? value : "100%";
}

export function PrivacySettingsButton() {
  return <button className={privacySettingsTrigger} type="button" onClick={(event) => window.dispatchEvent(new CustomEvent("c21:open-privacy", { detail: { trigger: event.currentTarget } }))}>Privacy Settings</button>;
}

export function SettingsButton() {
  return <button className={privacySettingsTrigger} type="button" data-settings-trigger aria-haspopup="dialog" aria-controls="site-settings" onClick={(event) => window.dispatchEvent(new CustomEvent("c21:toggle-settings", { detail: { trigger: event.currentTarget } }))}>Settings</button>;
}

// `docked` drops the floating gear: the trigger lives in the footer instead, so it never covers page content.
export function SettingsControls({ tawkPropertyId, tawkWidgetId, docked = false }: { tawkPropertyId?: string; tawkWidgetId?: string; docked?: boolean }) {
  const pathname = usePathname();
  const theme = useSyncExternalStore<ThemeMode>(subscribePreferences, currentTheme, () => "system");
  const fontScale = useSyncExternalStore(subscribePreferences, currentFontScale, () => "100%");
  const privacyRaw = useSyncExternalStore(subscribePreferences, () => readPreference("c21-privacy-preferences") ?? "", () => "");
  const privacy = useMemo(() => parsePrivacyPreferences(privacyRaw), [privacyRaw]);
  const [draftSupportChat, setDraftSupportChat] = useState(false);
  const [open, setOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [feedback, setFeedback] = useState("");
  const controlsRef = useRef<HTMLDivElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const privacyReturnFocus = useRef<HTMLElement | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const privacyDialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => { document.documentElement.dataset.theme = resolveTheme(theme, media.matches); };
    update();
    if (theme !== "system") return;
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [theme]);

  useEffect(() => { document.documentElement.style.fontSize = fontScale; }, [fontScale]);

  useEffect(() => {
    const update = () => {
      // When docked, only float once the button sits over the footer's reserved gutter (72px offset + 44px button).
      const footerTop = docked ? document.getElementById("site-footer")?.getBoundingClientRect().top : undefined;
      setShowBackToTop(window.scrollY > 300 && (footerTop === undefined || footerTop <= window.innerHeight - 116));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [docked, pathname]);

  useEffect(() => {
    const toggle = (event: Event) => {
      settingsButton.current = (event as CustomEvent<{ trigger: HTMLButtonElement }>).detail.trigger;
      setOpen((value) => !value);
    };
    window.addEventListener("c21:toggle-settings", toggle);
    return () => window.removeEventListener("c21:toggle-settings", toggle);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: Event) => {
      const target = event.target as Node;
      if ((target as Element).closest?.("[data-settings-trigger]")) return;
      if (!controlsRef.current?.contains(target) && !dialog.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  useEffect(() => {
    const openPrivacy = (event: Event) => {
      const trigger = (event as CustomEvent<{ trigger?: HTMLElement }>).detail?.trigger;
      privacyReturnFocus.current = trigger ?? settingsButton.current;
      setOpen(false);
      setDraftSupportChat(privacy.supportChat);
      setPrivacyOpen(true);
    };
    window.addEventListener("c21:open-privacy", openPrivacy);
    return () => window.removeEventListener("c21:open-privacy", openPrivacy);
  }, [privacy.supportChat]);

  useEffect(() => {
    if (!open && !privacyOpen) return;
    const target = privacyOpen ? privacyDialog.current : dialog.current;
    target?.querySelector<HTMLElement>("button, input, a[href]")?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (privacyOpen) {
          setPrivacyOpen(false);
          privacyReturnFocus.current?.focus();
        } else {
          setOpen(false);
          settingsButton.current?.focus();
        }
      }
      if (event.key !== "Tab" || !target) return;
      const items = [...target.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), a[href]')];
      if (!items.length) return;
      const first = items[0];
      const last = items.at(-1)!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, privacyOpen]);

  function saveTheme(value: ThemeMode) {
    try {
      window.localStorage.setItem("c21-theme", value);
      window.dispatchEvent(new Event(preferenceChangeEvent));
      setFeedback(`Theme set to ${value}.`);
    } catch {
      setFeedback("Your theme preference could not be saved in this browser.");
    }
  }

  function saveFontScale(value: FontScale) {
    try {
      window.localStorage.setItem("c21-font-scale", value);
      window.dispatchEvent(new Event(preferenceChangeEvent));
      setFeedback(`Font size set to ${value}.`);
    } catch {
      setFeedback("Your font size preference could not be saved in this browser.");
    }
  }

  function savePrivacyPreferences() {
    const next = { supportChat: draftSupportChat };
    try {
      window.localStorage.setItem("c21-privacy-preferences", JSON.stringify(next));
      window.dispatchEvent(new Event(preferenceChangeEvent));
      setPrivacyOpen(false);
      privacyReturnFocus.current?.focus();
      setFeedback("Privacy preferences saved.");
    } catch {
      setFeedback("Your privacy preferences could not be saved in this browser.");
    }
  }

  const tawkEnabled = shouldLoadTawk(privacy, tawkPropertyId, tawkWidgetId, pathname);
  const tawkConfig = `window.Tawk_API=window.Tawk_API||{};window.Tawk_API.customStyle=${JSON.stringify({
    visibility: {
      desktop: { position: "bl", x: 16, y: 16 },
      mobile: { position: "bl", x: 16, y: 16 },
    },
  })};`;

  return <>
    <div className="[body:has([data-cms-editor])_&]:hidden">
    {!(pathname === "/admin" || pathname.startsWith("/admin/")) && <div ref={controlsRef} className={floatingControls}>
      {showBackToTop && <button className={floatingControl} type="button" aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}><svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 15 6-6 6 6" /></svg></button>}
      {!docked && <button ref={settingsButton} className={floatingControl} type="button" aria-label="Settings" aria-expanded={open} aria-controls="site-settings" onClick={() => setOpen((value) => !value)}><span aria-hidden="true">⚙</span></button>}
    </div>}
    {open && <div ref={dialog} className={settingsPopover} id="site-settings" role="dialog" aria-labelledby="settings-heading">
      <h2 id="settings-heading">Settings</h2>
      <fieldset><legend>Theme mode</legend><div className={preferenceOptions}>{themeModes.map((mode) => <button type="button" key={mode} aria-pressed={theme === mode} onClick={() => saveTheme(mode)}>{mode[0].toUpperCase() + mode.slice(1)}</button>)}</div></fieldset>
      <fieldset><legend>Font size</legend><div className={preferenceOptions}>{fontScales.map((scale) => <button type="button" key={scale} aria-pressed={fontScale === scale} onClick={() => saveFontScale(scale)}>{scale}</button>)}</div></fieldset>
      <nav className={settingsLinks} aria-label="Privacy and terms"><Link href="/privacy">Privacy Policy</Link><Link href="/terms">Terms of Service</Link></nav>
      <button className={privacySettingsTrigger} type="button" onClick={() => { privacyReturnFocus.current = settingsButton.current; setDraftSupportChat(privacy.supportChat); setOpen(false); setPrivacyOpen(true); }}>Privacy &amp; Cookie Preferences</button>
      <p className={settingsFeedback} aria-live="polite">{feedback}</p>
    </div>}
    {privacyOpen && <div className={privacyBackdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) { setPrivacyOpen(false); privacyReturnFocus.current?.focus(); } }}>
      <div ref={privacyDialog} className={privacyModal} role="dialog" aria-modal="true" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading">Privacy &amp; Cookie Preferences</h2>
        <p>Essential site storage keeps your display preferences. Optional support chat is provided by Tawk.to and is not loaded unless you enable it.</p>
        <label className={privacyChoice}><input type="checkbox" checked={draftSupportChat} onChange={(event) => setDraftSupportChat(event.target.checked)} /> Allow optional Tawk.to support chat</label>
        <div className={privacyActions}><button type="button" className={buttonClass("outline")} onClick={() => { setPrivacyOpen(false); privacyReturnFocus.current?.focus(); }}>Cancel</button><button type="button" className={buttonClass("primary")} onClick={savePrivacyPreferences}>Save preferences</button></div>
        <p className={settingsFeedback} aria-live="polite">{feedback}</p>
      </div>
    </div>}
    </div>
    {tawkEnabled && <>
      <Script id="c21-tawk-config" strategy="lazyOnload" dangerouslySetInnerHTML={{ __html: tawkConfig }} />
      <Script id="c21-tawk-widget" src={`https://embed.tawk.to/${encodeURIComponent(tawkPropertyId ?? "")}/${encodeURIComponent(tawkWidgetId ?? "")}`} strategy="lazyOnload" />
    </>}
  </>;
}
