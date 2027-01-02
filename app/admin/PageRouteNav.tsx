"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { globalRoute, publicRoutes } from "@/lib/cms-sections";
import { pageLabels } from "@/lib/admin-nav";
import { sectionEditor } from "@/lib/layout-classes";

export function PageRouteNav({ route }: { route: string }) {
  const router = useRouter();
  const routes = [...publicRoutes, globalRoute];
  return <nav aria-label="Choose a page to edit">
    <div className="my-4 sm:hidden">
      <label htmlFor="cms-page-select" className="mb-1 block font-bold">Page</label>
      <select id="cms-page-select" className="min-h-11 w-full" value={route} onChange={(event) => router.push(`/admin/sections?route=${encodeURIComponent(event.target.value)}`)}>
        {routes.map((item) => <option key={item} value={item}>{pageLabels[item] ?? item}</option>)}
      </select>
    </div>
    <div className={`${sectionEditor.routeNav} hidden sm:flex`}>
      {routes.map((item) => <Link key={item} href={`/admin/sections?route=${encodeURIComponent(item)}`} aria-current={item === route ? "page" : undefined} className={item === route ? "badge" : "text-link"}>{pageLabels[item] ?? item}</Link>)}
    </div>
  </nav>;
}
