"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/Brand";
import type { AdminNavGroup } from "@/lib/admin-nav";
import { signOutAdmin } from "./actions";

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

  const current = (href: string) => (href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)) ? "page" : undefined;

  return <aside className="admin-sidebar">
    <div className="admin-sidebar-bar">
      <Link href="/admin" className="admin-brand" aria-label="C21 administration home"><Brand compact /></Link>
      <button ref={toggle} type="button" className="button button-outline button-small admin-nav-toggle" aria-expanded={open} aria-controls="admin-nav-panel" onClick={() => setOpen(!open)}>{open ? "Close menu" : "Menu"}</button>
    </div>
    <div id="admin-nav-panel" className="admin-nav-panel" data-open={open}>
      <p className="admin-role">Content management · {role}</p>
      <nav aria-label="Administration">
        <Link href="/admin" aria-current={current("/admin")} onClick={() => setOpen(false)}>Dashboard</Link>
        {groups.map((group) => <div className="admin-nav-group" key={group.title}>
          <p className="admin-nav-heading">{group.title}</p>
          {group.items.map((item) => <Link key={item.href} href={item.href} aria-current={current(item.href)} onClick={() => setOpen(false)}>{item.label}</Link>)}
        </div>)}
      </nav>
      <div className="admin-nav-footer">
        <Link href="/">← View website</Link>
        <p className="admin-user">{email}</p>
        <form action={signOutAdmin}><button type="submit" className="button button-outline button-small">Sign out</button></form>
      </div>
    </div>
  </aside>;
}
