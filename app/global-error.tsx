"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="en"><body style={{ fontFamily: "system-ui, sans-serif", padding: "2rem" }}>
    <h1>Something went wrong</h1>
    <p>The site couldn’t load. Please try again, or come back in a few minutes.</p>
    <button type="button" onClick={reset}>Try again</button></body></html>;
}
