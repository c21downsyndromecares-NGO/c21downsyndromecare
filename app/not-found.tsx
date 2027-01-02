import Link from "next/link";
import { SiteFrame } from "@/components/SiteFrame";
import { buttonClass } from "@/lib/button-classes";
import { eyebrow } from "@/lib/ui-classes";
import { pageMain, statusPage } from "@/lib/page-classes";

export default function NotFound() {
  return <SiteFrame><main id="main-content" tabIndex={-1} className={`${pageMain} ${statusPage}`}><p className={eyebrow}>404 · Page not found</p><h1>We couldn’t find that page.</h1><Link className={buttonClass("primary")} href="/">Return home</Link></main></SiteFrame>;
}
