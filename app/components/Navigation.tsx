"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand } from "./Brand";
import { navCta, primaryNavLinks } from "../lib/nav-links";
import { buttonClass } from "@/lib/button-classes";
import { breadcrumb, searchPanel } from "@/lib/page-classes";

const navLink = "inline-flex min-h-11 items-center gap-[5px] whitespace-nowrap py-2 text-[.93rem] font-[650] text-(--ink) no-underline hover:text-(--c21-blue) max-[1024px]:text-[.84rem]";
const iconButton = "inline-grid size-[42px] cursor-pointer place-items-center rounded-lg border border-transparent bg-transparent text-[1.3rem] hover:bg-(--surface-soft)";
const drawerLink = "block rounded-[7px] px-3 py-2.5 text-(--ink) no-underline hover:bg-(--surface-soft)";

export function Navigation() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); menuButton.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-20 border-b border-(--line) bg-white/98 [[data-theme=dark]_&]:bg-[rgb(17_24_39/.98)]">
      <nav className="mx-auto flex h-[82px] w-[min(100%-40px,var(--content-width))] items-center justify-between gap-6 max-[1024px]:h-[72px] max-[768px]:h-[68px] max-[768px]:w-[calc(100%-32px)] max-[768px]:gap-2" aria-label="Main navigation">
        <Link href="/" className="inline-flex flex-none items-center" aria-label="Chromosome 21 Down Syndrome Care Foundation home"><Brand /></Link>
        <div className="flex items-center gap-[17px] max-[1024px]:gap-[11px] max-[901px]:hidden">
          {primaryNavLinks.map((link) => <Link className={navLink} key={link.href} href={link.href} aria-current={pathname === link.href ? "page" : undefined}>{link.label}</Link>)}
        </div>
        <div className="flex items-center gap-3 max-[768px]:gap-[5px]">
          <button className={`${iconButton} max-[768px]:hidden`} aria-label="Search this site" aria-expanded={searchOpen} aria-controls="site-search-panel" onClick={() => setSearchOpen(!searchOpen)}>⌕</button>
          <Link className={buttonClass("gold", { small: true, extra: "max-[381px]:min-h-[38px]! max-[381px]:px-2.5! max-[381px]:py-[7px]! max-[381px]:text-[.85rem]" })} href={navCta.href}>{navCta.label}</Link>
          <button ref={menuButton} className={`${iconButton} min-[901px]:hidden`} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)}>{open ? "×" : "☰"}</button>
        </div>
      </nav>
      {searchOpen && <form className={searchPanel} id="site-search-panel" action="/search"><label htmlFor="site-search">Search Chromosome 21 Down Syndrome Care Foundation</label><input id="site-search" name="q" type="search" autoFocus placeholder="Search programs, stories and resources" /><button className={buttonClass("primary")} type="submit">Search</button></form>}
      {open && <div className="hidden max-[901px]:flex max-[901px]:max-h-[calc(100vh-114px)] max-[901px]:flex-col max-[901px]:overflow-y-auto max-[901px]:border-t max-[901px]:border-(--line) max-[901px]:bg-(--surface) max-[901px]:px-4 max-[901px]:pt-2 max-[901px]:pb-[18px]" id="mobile-navigation" role="navigation" aria-label="Mobile navigation">
        {primaryNavLinks.map((link) => <Link className={drawerLink} key={link.href} href={link.href} onClick={() => setOpen(false)}>{link.label}</Link>)}
        <Link className={buttonClass("gold", { extra: "mt-2.5" })} href={navCta.href} onClick={() => setOpen(false)}>{navCta.label}</Link>
        <div className="mx-3 my-1.5 flex flex-wrap gap-3 border-t border-(--line) pt-2 text-[.86rem]"><Link className="py-1" href="/safeguarding" onClick={() => setOpen(false)}>Safeguarding</Link><Link className="py-1" href="/privacy" onClick={() => setOpen(false)}>Privacy</Link><Link className="py-1" href="/terms" onClick={() => setOpen(false)}>Terms</Link></div>
        </div>}
      {pathname !== "/" && <div className={breadcrumb}><nav aria-label="Breadcrumb"><ol><li><Link href="/">Home</Link></li><li aria-current="page">{pathname.split("/").filter(Boolean).at(-1)?.replaceAll("-", " ")}</li></ol></nav></div>}
    </header>
  );
}
