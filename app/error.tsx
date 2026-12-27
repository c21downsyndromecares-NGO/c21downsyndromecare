"use client";
import { useEffect } from "react";
import { buttonClass } from "@/lib/button-classes";
import { section } from "@/lib/layout-classes";

export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (error.digest === "NEXT_NOT_FOUND" || error.digest === "NEXT_REDIRECT") return;
    void fetch("/api/report-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: error.message, digest: error.digest, route: window.location.pathname, stack: error.stack }),
      keepalive: true,
    }).catch(() => undefined);
  }, [error]);
  return <main id="main" className={`${section} container`}><h1>Something went wrong</h1>
    <p>We couldn’t load this page. Your information has not been lost. Please try again.</p>
    <button type="button" className={buttonClass("primary")} onClick={reset}>Try again</button></main>;
}
