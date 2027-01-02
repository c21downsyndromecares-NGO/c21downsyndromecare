import Link from "next/link";
import { SiteFrame } from "@/components/SiteFrame";
import { buttonClass } from "@/lib/button-classes";
import { eyebrow } from "@/lib/ui-classes";
import { pageMain, statusPage } from "@/lib/page-classes";

export const metadata = { title: "Verify a donation" };
export default function DonationVerifyPage() {
  return <SiteFrame><main id="main-content" tabIndex={-1} className={`${pageMain} ${statusPage}`}><p className={eyebrow}>Donation support</p><h1>Verify a donation</h1><p>Payment reference lookup is not enabled until Paystack and the Chromosome 21 Down Syndrome Care Foundation donation ledger are configured. If you have a payment question, contact the foundation and include your Paystack reference — never send card details.</p><Link className={buttonClass("primary")} href="/contact">Contact Chromosome 21 Down Syndrome Care Foundation</Link></main></SiteFrame>;
}
