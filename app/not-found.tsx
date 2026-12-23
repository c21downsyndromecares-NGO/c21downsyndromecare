import Link from "next/link";
import { SiteFrame } from "@/components/SiteFrame";
import { buttonClass } from "@/lib/button-classes";
import { eyebrow } from "@/lib/ui-classes";

export default function NotFound() {
  return <SiteFrame><main id="main" className="page-main status-page"><p className={eyebrow}>404 · Page not found</p><h1>We couldn’t find that page.</h1><Link className={buttonClass("primary")} href="/">Return home</Link></main></SiteFrame>;
}
