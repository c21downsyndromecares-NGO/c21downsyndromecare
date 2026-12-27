"use client";
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (error.digest === "NEXT_NOT_FOUND" || error.digest === "NEXT_REDIRECT") return;
    void fetch("/api/report-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: error.message, digest: error.digest, route: window.location.pathname, stack: error.stack }),
      keepalive: true,
    }).catch(() => undefined);
  }, [error]);
  return <html lang="en"><body style={{ fontFamily: "system-ui, sans-serif", padding: "2rem" }}>
    <h1>Something went wrong</h1>
    <p>The site couldn’t load. Please try again, or come back in a few minutes.</p>
    <button type="button" onClick={reset}>Try again</button></body></html>;
}
