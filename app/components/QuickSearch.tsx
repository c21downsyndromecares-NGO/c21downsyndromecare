"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { quickLinks, type SearchResult } from "@/lib/search";
import { SearchResultLink } from "./SearchResults";

export function QuickSearch({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    input.current?.focus();
    return () => { element?.close(); };
  }, []);

  useEffect(() => {
    if (!query.trim()) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Search request failed");
        const data: { results: SearchResult[] } = await response.json();
        setResults(data.results);
        setStatus("ready");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query]);

  const active = query.trim().length > 0;
  const shown = results.slice(0, 8);
  const categories = [...new Set(shown.map((result) => result.category))];
  const close = () => { dialog.current?.close(); onClose(); };
  return <dialog ref={dialog} aria-labelledby="quick-search-title" aria-modal="true" onCancel={(event) => { event.preventDefault(); close(); }}
    onClick={(event) => { if (event.target === dialog.current) close(); }}
    onKeyDown={(event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const links = Array.from(dialog.current?.querySelectorAll<HTMLAnchorElement>("[data-search-links] a") ?? []);
      if (!links.length) return;
      event.preventDefault();
      const index = links.indexOf(document.activeElement as HTMLAnchorElement);
      const next = index < 0 ? (event.key === "ArrowDown" ? 0 : links.length - 1) : (index + (event.key === "ArrowDown" ? 1 : -1) + links.length) % links.length;
      links[next]?.focus();
    }}
    className="fixed inset-0 m-auto max-h-[min(85dvh,740px)] w-[min(680px,calc(100%-32px))] max-w-none overflow-y-auto rounded-2xl border border-(--line) bg-(--surface) p-5 text-(--ink) shadow-[0_18px_56px_rgb(0_0_0/.35)] backdrop:bg-black/60 sm:p-6">
    <div className="mb-4 flex items-start justify-between gap-3"><div><h2 id="quick-search-title" className="mb-1 text-2xl">Search &amp; quick navigation</h2><p className="mb-0 text-sm text-(--muted)">Find a page, project, story or answer.</p></div><button type="button" aria-label="Close search" onClick={close} className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-(--line) text-2xl">×</button></div>
    <form action="/search"><label htmlFor="quick-search-input" className="mb-1 block font-bold">Search this site</label><input ref={input} id="quick-search-input" name="q" type="search" maxLength={120} value={query} onChange={(event) => { setQuery(event.target.value); setStatus(event.target.value.trim() ? "loading" : "idle"); }} placeholder="Try donate, volunteer or projects" /></form>
    <div data-search-links className="mt-5">
      {!active ? <><h3 className="mb-3 text-base">Quick navigation</h3><div className="flex flex-wrap gap-2">{quickLinks.map((link) => <Link key={link.href} href={link.href} onClick={close} className="inline-flex min-h-11 items-center rounded-full border border-(--line) bg-(--surface-soft) px-4 font-bold text-(--ink) no-underline hover:underline">{link.title}</Link>)}</div></> : <>
        <p aria-live="polite" className="text-sm text-(--muted)">{status === "loading" ? "Searching…" : status === "error" ? "Search is unavailable. Please try again." : `${results.length} result${results.length === 1 ? "" : "s"}`}</p>
        {status === "ready" && categories.map((category) => <section key={category} className="mb-4"><h3 className="mb-2 text-base">{category}</h3><div className="grid gap-2">{shown.filter((result) => result.category === category).map((result, index) => <SearchResultLink key={`${result.href}-${result.title}-${index}`} result={result} query={query.trim()} onNavigate={close} />)}</div></section>)}
        {status === "ready" && !results.length && <><p>Try another search or visit a suggested page:</p><div className="mb-4 flex flex-wrap gap-2">{quickLinks.map((link) => <Link key={link.href} href={link.href} onClick={close} className="inline-flex min-h-11 items-center rounded-full border border-(--line) bg-(--surface-soft) px-4 font-bold text-(--ink) no-underline hover:underline">{link.title}</Link>)}</div></>}
        <Link href={`/search?q=${encodeURIComponent(query.trim())}`} onClick={close} className="inline-flex min-h-11 items-center font-bold">View all {status === "ready" ? results.length : ""} results on search →</Link>
      </>}
    </div>
  </dialog>;
}
