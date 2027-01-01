"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { BANNER_BOTTOM_VAR, focusField, stickyTopOffset } from "@/lib/form-feedback";
import { SITE_ERROR_EVENT, emptySiteErrorState, normalizeSiteError, remainingMs, siteErrorReducer, type SiteError, type SiteErrorInput } from "@/lib/site-error";

type SiteErrorApi = { showSiteError: (input: SiteErrorInput) => void; dismissSiteError: () => void };
const SiteErrorContext = createContext<SiteErrorApi | null>(null);

export function useSiteError(): SiteErrorApi {
  const api = useContext(SiteErrorContext);
  if (!api) throw new Error("useSiteError must be used inside SiteErrorProvider.");
  return api;
}

export function SiteErrorProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(siteErrorReducer, emptySiteErrorState);
  const sequence = useRef(0);
  const showSiteError = useCallback((input: SiteErrorInput) => {
    const error = normalizeSiteError(input, ++sequence.current);
    if (error) dispatch({ type: "show", error });
  }, []);
  const dismissSiteError = useCallback(() => dispatch({ type: "dismiss" }), []);
  const api = useMemo(() => ({ showSiteError, dismissSiteError }), [showSiteError, dismissSiteError]);

  // The window event lets plain helpers (showSiteError from "@/lib/site-error") reach the provider without hooks.
  useEffect(() => {
    const listener = (event: Event) => showSiteError((event as CustomEvent<SiteErrorInput>).detail);
    window.addEventListener(SITE_ERROR_EVENT, listener);
    return () => window.removeEventListener(SITE_ERROR_EVENT, listener);
  }, [showSiteError]);

  return <SiteErrorContext.Provider value={api}>
    {children}
    <div role="alert" aria-live="assertive" aria-atomic="true" className="pointer-events-none fixed inset-x-0 top-0 z-40">
      {state.current && <Banner key={state.current.id} error={state.current} onDismiss={() => dispatch({ type: "dismiss", id: state.current?.id })} />}
    </div>
  </SiteErrorContext.Provider>;
}

function Banner({ error, onDismiss }: { error: SiteError; onDismiss: () => void }) {
  const [paused, setPaused] = useState(false);
  const [top, setTop] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const remaining = useRef(error.durationMs);

  // Anchor under the sticky header and publish the banner's bottom edge so form scrolling can clear it.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const place = () => {
      root.style.removeProperty(BANNER_BOTTOM_VAR);
      const headerBottom = stickyTopOffset();
      setTop(headerBottom);
      root.style.setProperty(BANNER_BOTTOM_VAR, `${headerBottom + (ref.current?.offsetHeight ?? 0)}px`);
    };
    place();
    window.addEventListener("resize", place);
    return () => { window.removeEventListener("resize", place); root.style.removeProperty(BANNER_BOTTOM_VAR); };
  }, [error.id]);

  // Counts down only while not hovered or focused; pausing banks the time already spent.
  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const timer = window.setTimeout(onDismiss, remaining.current);
    return () => { window.clearTimeout(timer); remaining.current = remainingMs(remaining.current, started, Date.now()); };
  }, [paused, onDismiss]);

  return <div ref={ref} data-site-banner data-testid="site-error-banner" style={{ marginTop: top }}
    className="pointer-events-auto animate-banner-in bg-red-800 text-white shadow-lg motion-reduce:animate-none"
    onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
    onFocus={() => setPaused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }}
    onKeyDown={(event) => { if (event.key === "Escape") onDismiss(); }}>
    <div className="mx-auto flex w-[min(100%-24px,var(--content-width))] items-start gap-3 py-3">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 size-6 shrink-0"><path d="M15 9l-6 6m0-6l6 6M8.3 2h7.4L22 8.3v7.4L15.7 22H8.3L2 15.7V8.3z" /></svg>
      <div className="min-w-0 flex-1">
        <p className="m-0 text-base leading-snug font-extrabold wrap-anywhere">{error.title}</p>
        <p className="m-0 mt-0.5 text-sm leading-snug wrap-anywhere">{error.message}</p>
        {error.actionHint && <p className="m-0 mt-1 text-sm leading-snug font-semibold wrap-anywhere">Next: {error.actionHint}</p>}
        {error.fieldId && <button type="button" onClick={() => focusField(error.fieldId)} className="mt-1 inline-flex min-h-11 items-center rounded-md border border-white px-3 text-sm font-bold hover:bg-white/15">Jump to field</button>}
      </div>
      <button type="button" aria-label="Dismiss error" onClick={onDismiss} className="-mr-1 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-2xl leading-none font-bold hover:bg-white/15"><span aria-hidden="true">×</span></button>
    </div>
    <div className="h-2 bg-black/40" aria-hidden="true">
      <div data-testid="countdown-bar" className="h-full origin-left animate-countdown bg-yellow-300" style={{ animationDuration: `${error.durationMs}ms`, animationPlayState: paused ? "paused" : "running" }} />
    </div>
  </div>;
}
