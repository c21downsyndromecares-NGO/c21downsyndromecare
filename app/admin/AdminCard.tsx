import Link from "next/link";
import type { ReactNode } from "react";
import { adminCard } from "@/lib/admin-classes";

export type AdminCardIcon = "pages" | "media" | "people" | "giving" | "mail" | "health" | "traffic" | "incidents" | "security";

const icons: Record<AdminCardIcon, string> = {
  pages: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  media: "M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M9 9h.01",
  people: "M16 19v-1a4 4 0 00-4-4H8a4 4 0 00-4 4v1M10 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM20 19v-1a3 3 0 00-2-2.8M16 4.2a3.5 3.5 0 010 6.6",
  giving: "M12 21s-7-4.4-9-9a5 5 0 019-3 5 5 0 019 3c-2 4.6-9 9-9 9z",
  mail: "M3 6h18v12H3zM3 7l9 7 9-7",
  health: "M3 12h4l3-7 4 14 3-7h4",
  traffic: "M4 20V10M10 20V4M16 20v-8M22 20H2",
  incidents: "M12 9v4m0 4h.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  security: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4",
};

export function AdminCardIconSvg({ icon }: { icon: AdminCardIcon }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-5 shrink-0"><path d={icons[icon]} /></svg>;
}

// One visual system for every /admin card: icon tile, title, optional live badge, description and an "Open" cue.
export function AdminCard({ href, title, icon, description, badge, meta, testId }: {
  href: string; title: string; icon: AdminCardIcon; description: string; badge?: ReactNode; meta?: ReactNode; testId?: string;
}) {
  return <li className="flex">
    <Link href={href} className={adminCard} data-testid={testId ?? "admin-card"}>
      <span className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--blue-soft) text-(--c21-blue)"><AdminCardIconSvg icon={icon} /></span>
        <strong className="text-base leading-tight">{title}</strong>
      </span>
      {badge && <span className="flex flex-wrap items-center gap-2">{badge}</span>}
      <span className="text-sm font-normal text-(--muted)">{description}</span>
      {meta && <span className="text-xs font-normal text-(--muted)">{meta}</span>}
      <span className="mt-auto pt-1 text-sm font-bold text-(--link-color) group-hover:underline">Open <span aria-hidden="true">→</span></span>
    </Link>
  </li>;
}

const pillBase = "inline-flex min-h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold whitespace-nowrap";
export const pillNeutral = `${pillBase} border border-(--line) bg-(--surface-soft) text-(--ink)`;
export const pillOk = `${pillBase} bg-green-700 text-white`;
export const pillWarn = `${pillBase} bg-amber-300 text-slate-950`;
export const pillCritical = `${pillBase} bg-red-700 text-white`;
