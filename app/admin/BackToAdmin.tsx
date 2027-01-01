import Link from "next/link";

export function BackToAdmin({ href = "/admin", label = "← Back to Admin" }: { href?: string; label?: string }) {
  return <nav aria-label="Breadcrumb" className="mb-4">
    <Link href={href} className="inline-flex min-h-11 items-center rounded-md pr-3 text-sm font-bold text-(--link-color) underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--focus)">{label}</Link>
  </nav>;
}
