import type { Metadata } from "next";
import { DonationForm } from "@/components/DonationForm";
import { SiteFrame } from "@/components/SiteFrame";
import { PublishedSections } from "@/components/PublishedSections";
import { fixedHeroCopy } from "@/lib/content";
import { parseEnabledChannels, parseSupportedCurrencies, restrictChannels } from "@/lib/donation-config";
import { availableRecurringOptions } from "@/lib/donation-service.server";
import { getHeroOverride, listDonationTiers } from "@/lib/public-content";
import { donate, eyebrow } from "@/lib/ui-classes";
import { pageHeading, pageMain } from "@/lib/page-classes";

export const metadata: Metadata = { title: "Donate" };
export const dynamic = "force-dynamic";

export default async function DonatePage() {
  const [tiers, hero, recurringOptions] = await Promise.all([listDonationTiers(), getHeroOverride("/donate"), availableRecurringOptions()]);
  const currencies = parseSupportedCurrencies(process.env.PAYSTACK_SUPPORTED_CURRENCIES);
  const channels = parseEnabledChannels(process.env);
  return <SiteFrame><main id="main-content" tabIndex={-1} className={pageMain}><div className={pageHeading}><p className={eyebrow}>Support Chromosome 21 Down Syndrome Care Foundation</p><h1>{hero.title || fixedHeroCopy["/donate"].title}</h1><p>{hero.description || fixedHeroCopy["/donate"].description}</p></div><div className={donate.layout}><aside className={donate.aside}><h2>Give with confidence</h2><p>Payments are securely processed by Paystack. We do not store card details.</p><p>A payment is treated as confirmed only after Paystack server-side verification and database reconciliation.</p><p>Public anonymity controls acknowledgements only; payment providers still process the information required to complete a transaction.</p></aside><DonationForm tiers={tiers} currencies={currencies} channels={channels} restrictChannels={restrictChannels(process.env)} recurringOptions={recurringOptions} /></div><PublishedSections route="/donate" /></main></SiteFrame>;
}
