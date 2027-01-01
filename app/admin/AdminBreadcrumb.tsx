import Link from "next/link";
import { eyebrow } from "@/lib/ui-classes";

const backLink = "inline-flex min-h-11 items-center gap-1 rounded-md px-1 font-semibold text-(--c21-blue) no-underline hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 [[data-theme=dark]_&]:text-(--ink)";

// Every admin sub-page starts with a clear way back, then where the editor is.
export function AdminBreadcrumb({ trail = [] }: { trail?: { href: string; label: string }[] }) {
  return <div className="flex flex-wrap items-center gap-x-4">
    <Link href="/admin" className={backLink}>← Back to Admin</Link>
    {trail.length > 0 && <nav aria-label="Breadcrumb"><p className={`${eyebrow} m-0`}>{trail.map((item, index) => <span key={item.href}>{index > 0 && " / "}<Link href={item.href}>{item.label}</Link></span>)}</p></nav>}
  </div>;
}
