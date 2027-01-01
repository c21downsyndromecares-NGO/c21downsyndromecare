"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand } from "./Brand";
import { navCta, primaryNavLinks } from "../lib/nav-links";
import { buttonClass } from "@/lib/button-classes";
import { breadcrumb } from "@/lib/page-classes";
import { QuickSearch } from "./QuickSearch";

const navLink = "inline-flex min-h-11 items-center gap-[5px] whitespace-nowrap py-2 text-[.93rem] font-[650] text-(--ink) no-underline hover:text-(--c21-blue) max-[1024px]:text-[.84rem]";
const iconButton = "inline-grid size-[44px] shrink-0 cursor-pointer place-items-center rounded-lg border border-transparent bg-transparent text-[1.3rem] hover:bg-(--surface-soft) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--focus)";
const drawerLink = "block rounded-[7px] px-3 py-2.5 text-(--ink) no-underline hover:bg-(--surface-soft)";

export function Navigation() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const editing = target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "");
      if (!searchOpen && !event.altKey && ((event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) || (event.key === "/" && !editing && !event.metaKey && !event.ctrlKey))) {
        event.preventDefault();
        setOpen(false);
        setSearchOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [searchOpen]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); menuButton.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-20 border-b border-(--line) bg-(--surface)">
      <nav className="mx-auto flex h-[82px] w-[min(100%-40px,var(--content-width))] items-center justify-between gap-6 max-[1100px]:gap-2 max-[1024px]:h-[72px] max-[768px]:h-[68px] max-[768px]:w-[calc(100%-32px)]" aria-label="Main navigation">
        <Link href="/" className="inline-flex flex-none items-center" aria-label="Chromosome 21 Down Syndrome Care Foundation home"><Brand /></Link>
        <div className="flex items-center gap-[17px] max-[1024px]:gap-[11px] max-[901px]:hidden">
          {primaryNavLinks.map((link) => <Link className={navLink} key={link.href} href={link.href} aria-current={pathname === link.href ? "page" : undefined}>{link.label}</Link>)}
        </div>
        <div className="flex shrink-0 items-center gap-3 max-[1100px]:gap-[5px]">
          <button ref={searchButton} className={iconButton} aria-label="Search this site" aria-haspopup="dialog" aria-expanded={searchOpen} onClick={() => setSearchOpen(true)}><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m16 16 4 4" /></svg></button>
          <Link className={buttonClass("gold", { small: true, extra: "shrink-0 max-[381px]:min-h-11! max-[381px]:px-2.5! max-[381px]:text-[.85rem]" })} href={navCta.href}>{navCta.label}</Link>
          <button ref={menuButton} className={`${iconButton} min-[901px]:hidden`} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)}>{open ? "×" : "☰"}</button>
        </div>
      </nav>
      {searchOpen && <QuickSearch onClose={() => { setSearchOpen(false); searchButton.current?.focus(); }} />}
      {open && <div className="hidden max-[901px]:flex max-[901px]:max-h-[calc(100vh-114px)] max-[901px]:flex-col max-[901px]:overflow-y-auto max-[901px]:border-t max-[901px]:border-(--line) max-[901px]:bg-(--surface) max-[901px]:px-4 max-[901px]:pt-2 max-[901px]:pb-[18px]" id="mobile-navigation" role="navigation" aria-label="Mobile navigation">
        {primaryNavLinks.map((link) => <Link className={drawerLink} key={link.href} href={link.href} onClick={() => setOpen(false)}>{link.label}</Link>)}
        <Link className={buttonClass("gold", { extra: "mt-2.5" })} href={navCta.href} onClick={() => setOpen(false)}>{navCta.label}</Link>
        <div className="mx-3 my-1.5 flex flex-wrap gap-3 border-t border-(--line) pt-2 text-[.86rem]"><Link className="py-1" href="/safeguarding" onClick={() => setOpen(false)}>Safeguarding</Link><Link className="py-1" href="/privacy" onClick={() => setOpen(false)}>Privacy</Link><Link className="py-1" href="/terms" onClick={() => setOpen(false)}>Terms</Link></div>
        </div>}
      {pathname !== "/" && <div className={breadcrumb}><nav aria-label="Breadcrumb"><ol><li><Link href="/">Home</Link></li><li aria-current="page">{pathname.split("/").filter(Boolean).at(-1)?.replaceAll("-", " ")}</li></ol></nav></div>}
    </header>
  );
}
