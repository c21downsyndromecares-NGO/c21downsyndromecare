"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/Brand";
import { areaForPath, type AdminNavGroup } from "@/lib/admin-nav";
import { signOutAdmin } from "./actions";
import { buttonClass } from "@/lib/button-classes";
import { adminBrand, adminNavFooter, adminNavPanel, adminRole, adminSidebar, adminSidebarBar, adminUser } from "@/lib/admin-classes";

export function AdminNav({ groups, email, role }: { groups: AdminNavGroup[]; email: string; role: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); toggle.current?.focus(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const activeArea = areaForPath(pathname);
  const tabs = groups.filter((group) => group.id !== "system");
  const system = groups.find((group) => group.id === "system");

  return <aside className={adminSidebar}>
    <div className={adminSidebarBar}>
      <Link href="/admin" className={adminBrand} aria-label="C21 administration home"><Brand compact /></Link>
      <button ref={toggle} type="button" className={buttonClass("outline", { small: true, extra: "min-[1024px]:hidden" })} aria-expanded={open} aria-controls="admin-nav-panel" onClick={() => setOpen(!open)}>{open ? "Close menu" : "Menu"}</button>
    </div>
    <div id="admin-nav-panel" className={adminNavPanel} data-open={open}>
      <p className={adminRole}>Signed in as {role}</p>
      <nav aria-label="Administration">
        <Link href="/admin" aria-current={pathname === "/admin" ? "page" : undefined} onClick={() => setOpen(false)}>Dashboard</Link>
        {tabs.map((group) => <Link key={group.id} href={group.href} aria-current={activeArea === group.id ? "page" : undefined} onClick={() => setOpen(false)}>{group.title}</Link>)}
      </nav>
      <div className={adminNavFooter}>
        <Link href="/">← View website</Link>
        {system && <Link href={system.href} onClick={() => setOpen(false)}>System / Diagnostics</Link>}
        <p className={adminUser}>{email}</p>
        <form action={signOutAdmin}><button type="submit" className={buttonClass("outline", { small: true })}>Sign out</button></form>
      </div>
    </div>
  </aside>;
}
