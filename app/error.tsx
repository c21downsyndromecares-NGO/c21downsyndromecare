"use client";
import { useEffect } from "react";
import { buttonClass } from "@/lib/button-classes";
import { section } from "@/lib/layout-classes";
import { showSiteError } from "@/lib/site-error";

export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (error.digest === "NEXT_NOT_FOUND" || error.digest === "NEXT_REDIRECT") return;
    void fetch("/api/report-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: error.message, digest: error.digest, route: window.location.pathname, stack: error.stack }),
      keepalive: true,
    }).catch(() => undefined);
    // Deferred so the banner provider's listener is attached first.
    const notify = window.setTimeout(() => showSiteError({ title: "Something went wrong on this page", message: "We couldn’t load this page, but nothing you entered has been lost.", actionHint: "Press “Try again”, or come back in a few minutes.", key: "route-error" }), 0);
    return () => window.clearTimeout(notify);
  }, [error]);
  return <main id="main-content" tabIndex={-1} className={`${section} container`}><h1>Something went wrong</h1>
    <p>We couldn’t load this page. Your information has not been lost. Please try again.</p>
    <button type="button" className={buttonClass("primary")} onClick={reset}>Try again</button></main>;
}
