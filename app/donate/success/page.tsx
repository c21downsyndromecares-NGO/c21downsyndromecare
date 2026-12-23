import Link from "next/link";
import { SiteFrame } from "@/components/SiteFrame";
import { buttonClass } from "@/lib/button-classes";
import { eyebrow } from "@/lib/ui-classes";
import { pageMain, statusIcon, statusPage } from "@/lib/page-classes";

export const metadata = { title: "Donation status" };
export default function DonationSuccessPage() {
  return <SiteFrame><main id="main" className={`${pageMain} ${statusPage}`}><span className={statusIcon} aria-hidden="true">✓</span><p className={eyebrow}>Thank you for supporting C21</p><h1>Checking your donation status</h1><p>A return from Paystack does not by itself confirm a payment. We will confirm it after secure server-side verification.</p><Link className={buttonClass("primary")} href="/donate/verify">Verify payment status</Link></main></SiteFrame>;
}
