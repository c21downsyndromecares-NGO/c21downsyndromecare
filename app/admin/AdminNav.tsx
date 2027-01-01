"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/Brand";
import { areaForPath, type AdminNavGroup } from "@/lib/admin-nav";
import { signOutAdmin } from "./actions";
import { buttonClass } from "@/lib/button-classes";
import { adminBrand, adminNavFooter, adminNavPanel, adminRole, adminSidebar, adminSidebarBar, adminUser } from "@/lib/admin-classes";

function PendingIndicator({ onChange }: { onChange: (pending: boolean) => void }) {
  const { pending } = useLinkStatus();
  useEffect(() => {
    if (!pending) return;
    onChange(true);
    return () => onChange(false);
  }, [pending, onChange]);
  return null;
}

export function AdminNav({ groups, email, role }: { groups: AdminNavGroup[]; email: string; role: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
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
      <Link href="/admin" className={adminBrand} aria-label="Chromosome 21 Down Syndrome Care Foundation administration home"><Brand compact /></Link>
      <button ref={toggle} type="button" className={buttonClass("outline", { small: true, extra: "min-[1024px]:hidden" })} aria-expanded={open} aria-controls="admin-nav-panel" onClick={() => setOpen(!open)}>{open ? "Close menu" : "Menu"}</button>
      {loading && <span role="status" className="inline-flex items-center gap-1"><span aria-hidden="true" className="inline-block h-2 w-8 rounded bg-(--line) motion-safe:animate-pulse" /><span className="sr-only">Loading page</span></span>}
    </div>
    <div id="admin-nav-panel" className={adminNavPanel} data-open={open}>
      <p className={adminRole}>Signed in as {role}</p>
      <nav aria-label="Administration">
        <Link href="/admin" prefetch={false} onMouseEnter={() => router.prefetch("/admin")} onFocus={() => router.prefetch("/admin")} aria-current={pathname === "/admin" ? "page" : undefined} onClick={() => setOpen(false)}>Dashboard<PendingIndicator onChange={setLoading} /></Link>
        {tabs.map((group) => <div key={group.id}>
          <Link href={group.href} prefetch={false} onMouseEnter={() => router.prefetch(group.href)} onFocus={() => router.prefetch(group.href)} aria-current={activeArea === group.id ? "page" : undefined} onClick={() => setOpen(false)}>{group.title}<PendingIndicator onChange={setLoading} /></Link>
          {activeArea === group.id && <ul aria-label={`${group.title} shortcuts`} className="m-0 mb-1 ml-3 list-none border-l border-(--line) p-0 pl-2 text-[.92rem]">
            {[...group.records, ...group.items].map((item) => <li key={item.href}><Link href={item.href} aria-current={pathname === item.href ? "page" : undefined} onClick={() => setOpen(false)}>{item.label}</Link></li>)}
          </ul>}
        </div>)}
      </nav>
      <div className={adminNavFooter}>
        <Link href="/">← View website</Link>
        {system && <Link href={system.href} onClick={() => setOpen(false)}>Site Health &amp; Security</Link>}
        <Link href="/admin/security" aria-current={pathname === "/admin/security" ? "page" : undefined} onClick={() => setOpen(false)}>Account security</Link>
        <p className={adminUser}>{email}</p>
        <form action={signOutAdmin}><button type="submit" className={buttonClass("outline", { small: true })}>Sign out</button></form>
      </div>
    </div>
  </aside>;
}
