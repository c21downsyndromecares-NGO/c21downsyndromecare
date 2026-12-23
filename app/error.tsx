"use client";
import { buttonClass } from "@/lib/button-classes";
import { section } from "@/lib/layout-classes";

export default function RouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main id="main" className={`${section} container`}><h1>Something went wrong</h1>
    <p>We couldn’t load this page. Your information has not been lost. Please try again.</p>
    <button type="button" className={buttonClass("primary")} onClick={reset}>Try again</button></main>;
}
