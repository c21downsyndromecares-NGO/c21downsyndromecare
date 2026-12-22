"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand } from "./Brand";
import { navCta, primaryNavLinks } from "../lib/nav-links";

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
    <header className="site-header">
      <a className="skip-link" href="#main">Skip to main content</a>
      <nav className="nav-shell" aria-label="Main navigation">
        <Link href="/" className="brand-link" aria-label="C21 home"><Brand /></Link>
        <div className="desktop-nav">
          {primaryNavLinks.map((link) => <Link className="nav-link" key={link.href} href={link.href} aria-current={pathname === link.href ? "page" : undefined}>{link.label}</Link>)}
        </div>
        <div className="nav-actions">
          <button className="icon-button search-toggle" aria-label="Search this site" aria-expanded={searchOpen} aria-controls="site-search-panel" onClick={() => setSearchOpen(!searchOpen)}>⌕</button>
          <Link className="button button-gold button-small" href={navCta.href}>{navCta.label}</Link>
          <button ref={menuButton} className="icon-button mobile-toggle" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)}>{open ? "×" : "☰"}</button>
        </div>
      </nav>
      {searchOpen && <form className="search-panel" id="site-search-panel" action="/search"><label htmlFor="site-search">Search C21</label><input id="site-search" name="q" type="search" autoFocus placeholder="Search programs, stories and resources" /><button className="button button-primary" type="submit">Search</button></form>}
      {open && <div className="mobile-drawer" id="mobile-navigation" role="navigation" aria-label="Mobile navigation">
        {primaryNavLinks.map((link) => <Link key={link.href} href={link.href} onClick={() => setOpen(false)}>{link.label}</Link>)}
        <Link className="button button-gold" href={navCta.href} onClick={() => setOpen(false)}>{navCta.label}</Link>
        <div className="mobile-policy-links"><Link href="/safeguarding" onClick={() => setOpen(false)}>Safeguarding</Link><Link href="/privacy" onClick={() => setOpen(false)}>Privacy</Link><Link href="/terms" onClick={() => setOpen(false)}>Terms</Link></div>
        </div>}
      {pathname !== "/" && <div className="breadcrumb-wrap"><nav aria-label="Breadcrumb"><ol><li><Link href="/">Home</Link></li><li aria-current="page">{pathname.split("/").filter(Boolean).at(-1)?.replaceAll("-", " ")}</li></ol></nav></div>}
    </header>
  );
}
