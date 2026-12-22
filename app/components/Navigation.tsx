"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand } from "./Brand";

const mainLinks = [
  { href: "/about", label: "About" },
  { href: "/programs", label: "Programs" },
  { href: "/stories", label: "Stories" },
  { href: "/events", label: "Events" },
];

export function Navigation() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [involvedOpen, setInvolvedOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const aboutButton = useRef<HTMLButtonElement>(null);
  const involvedButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open && !aboutOpen && !involvedOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (open) { setOpen(false); menuButton.current?.focus(); }
        else if (aboutOpen) { setAboutOpen(false); aboutButton.current?.focus(); }
        else if (involvedOpen) { setInvolvedOpen(false); involvedButton.current?.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [aboutOpen, involvedOpen, open]);

  return (
    <header className="site-header">
      <a className="skip-link" href="#main">Skip to main content</a>
      <nav className="nav-shell" aria-label="Main navigation">
        <Link href="/" className="brand-link" aria-label="C21 home"><Brand /></Link>
        <div className="desktop-nav">
          <div className="nav-menu-wrap">
            <button ref={aboutButton} className="nav-link" aria-expanded={aboutOpen} aria-controls="about-menu" onClick={() => { setAboutOpen(!aboutOpen); setInvolvedOpen(false); }}>About <span aria-hidden="true">⌄</span></button>
            {aboutOpen && <div className="nav-popover" id="about-menu"><Link href="/about" onClick={() => setAboutOpen(false)}>About C21</Link><Link href="/about#mission" onClick={() => setAboutOpen(false)}>Our mission</Link><Link href="/about#governance" onClick={() => setAboutOpen(false)}>Governance</Link></div>}
          </div>
          {mainLinks.slice(1).map((link) => <Link className="nav-link" key={link.href} href={link.href} onClick={() => { setAboutOpen(false); setInvolvedOpen(false); }}>{link.label}</Link>)}
          <div className="nav-menu-wrap">
            <button ref={involvedButton} className="nav-link" aria-expanded={involvedOpen} aria-controls="involved-menu" onClick={() => { setInvolvedOpen(!involvedOpen); setAboutOpen(false); }}>Get involved <span aria-hidden="true">⌄</span></button>
            {involvedOpen && <div className="nav-popover" id="involved-menu"><Link href="/volunteer" onClick={() => setInvolvedOpen(false)}>Volunteer</Link><Link href="/partner" onClick={() => setInvolvedOpen(false)}>Partner with us</Link><Link href="/get-involved" onClick={() => setInvolvedOpen(false)}>Ways to support</Link></div>}
          </div>
          <Link className="nav-link" href="/resources" onClick={() => { setAboutOpen(false); setInvolvedOpen(false); }}>Resources</Link>
          <Link className="nav-link" href="/contact" onClick={() => { setAboutOpen(false); setInvolvedOpen(false); }}>Contact</Link>
        </div>
        <div className="nav-actions">
          <button className="icon-button search-toggle" aria-label="Search this site" aria-expanded={searchOpen} aria-controls="site-search-panel" onClick={() => setSearchOpen(!searchOpen)}>⌕</button>
          <Link className="button button-gold button-small" href="/donate">Donate</Link>
          <button ref={menuButton} className="icon-button mobile-toggle" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)}>{open ? "×" : "☰"}</button>
        </div>
      </nav>
      {searchOpen && <form className="search-panel" id="site-search-panel" action="/search"><label htmlFor="site-search">Search C21</label><input id="site-search" name="q" type="search" autoFocus placeholder="Search programs, stories and resources" /><button className="button button-primary" type="submit">Search</button></form>}
      {open && <div className="mobile-drawer" id="mobile-navigation" role="navigation" aria-label="Mobile navigation">
        <Link href="/about" onClick={() => setOpen(false)}>About C21</Link><Link href="/programs" onClick={() => setOpen(false)}>Programs</Link><Link href="/stories" onClick={() => setOpen(false)}>Stories</Link><Link href="/events" onClick={() => setOpen(false)}>Events</Link>
        <details><summary>Get involved</summary><Link href="/volunteer" onClick={() => setOpen(false)}>Volunteer</Link><Link href="/partner" onClick={() => setOpen(false)}>Partner with us</Link><Link href="/get-involved" onClick={() => setOpen(false)}>Ways to support</Link></details>
        <Link href="/resources" onClick={() => setOpen(false)}>Resources</Link><Link href="/contact" onClick={() => setOpen(false)}>Contact</Link><Link href="/faq" onClick={() => setOpen(false)}>FAQ</Link>
        <div className="mobile-policy-links"><Link href="/safeguarding" onClick={() => setOpen(false)}>Safeguarding</Link><Link href="/privacy" onClick={() => setOpen(false)}>Privacy</Link><Link href="/terms" onClick={() => setOpen(false)}>Terms</Link></div>
        <Link className="button button-gold" href="/donate" onClick={() => setOpen(false)}>Donate</Link>
      </div>}
      <div className="breadcrumb-wrap"><nav aria-label="Breadcrumb"><ol><li><Link href="/">Home</Link></li>{pathname !== "/" && <li aria-current="page">{pathname.split("/").filter(Boolean).at(-1)?.replaceAll("-", " ")}</li>}</ol></nav></div>
    </header>
  );
}
