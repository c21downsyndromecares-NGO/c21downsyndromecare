import type { Metadata } from "next";
import { DonationForm } from "@/components/DonationForm";
import { SiteFrame } from "@/components/SiteFrame";
import { listDonationTiers, listMonthlyPlans } from "@/lib/public-content";

export const metadata: Metadata = { title: "Donate" };
export const dynamic = "force-dynamic";

export default async function DonatePage() {
  const [tiers, plans] = await Promise.all([listDonationTiers(), listMonthlyPlans()]);
  return <SiteFrame><main id="main" className="page-main"><div className="page-heading"><p className="eyebrow">Support C21</p><h1>Support our mission</h1><p>Your generosity supports C21’s work. Contributions are processed by Paystack.</p></div><div className="donate-layout"><aside className="donate-aside"><h2>Give with confidence</h2><p>Payments are securely processed by Paystack. We do not store card details.</p><p>A payment is treated as confirmed only after Paystack server-side verification and database reconciliation.</p><p>Public anonymity controls acknowledgements only; payment providers still process the information required to complete a transaction.</p></aside><DonationForm tiers={tiers} plans={plans} /></div></main></SiteFrame>;
}
