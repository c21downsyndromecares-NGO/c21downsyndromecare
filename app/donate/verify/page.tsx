import Link from "next/link";
import { SiteFrame } from "@/components/SiteFrame";
import { buttonClass } from "@/lib/button-classes";
import { eyebrow } from "@/lib/ui-classes";

export const metadata = { title: "Verify a donation" };
export default function DonationVerifyPage() {
  return <SiteFrame><main id="main" className="page-main status-page"><p className={eyebrow}>Donation support</p><h1>Verify a donation</h1><p>Payment reference lookup is not enabled until Paystack and the C21 donation ledger are configured. If you have a payment question, contact the foundation and include your Paystack reference — never send card details.</p><Link className={buttonClass("primary")} href="/contact">Contact C21</Link></main></SiteFrame>;
}
