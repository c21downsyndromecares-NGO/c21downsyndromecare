"use client";
import { buttonClass } from "@/lib/button-classes";
import { section } from "@/lib/layout-classes";

export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main id="main-content" tabIndex={-1} className={`${section} container`}><h1>This admin page couldn’t load</h1>
    <p role="alert">Something went wrong while loading this page. Your saved content is safe. Try again, or sign in again if the problem continues.</p>
    <button type="button" className={buttonClass("primary")} onClick={reset}>Try again</button></main>;
}
