import Link from "next/link";
import { ClearDonationDraft } from "@/components/DonationDraft";
import { FormStatus, type FormStatusState } from "@/components/FormStatus";
import { SiteFrame } from "@/components/SiteFrame";
import { buttonClass } from "@/lib/button-classes";
import { DonationAppreciation } from "@/components/DonationAppreciation";
import { formatMoney } from "@/lib/donation-config";
import { sha256, verifyAndConfirm, type DonationRecord } from "@/lib/donation-flow";
import { createDonationFlowDeps, getPaystackSecret } from "@/lib/donation-service.server";
import { createManageToken } from "@/lib/manage-token";
import { eyebrow } from "@/lib/ui-classes";
import { pageMain, statusIcon, statusPage } from "@/lib/page-classes";

export const metadata = { title: "Thank you | Donation status" };
export const dynamic = "force-dynamic";

const messages = {
  pending: "Paystack has not confirmed this payment yet. Please check again in a minute; nothing has been recorded as received.",
  failed: "The payment was not completed and you have not been charged by Chromosome 21 Down Syndrome Care Foundation. Your details are saved in this browser, so you can try again.",
  mismatch: "We could not match this payment to your donation, so it was not confirmed. If you were charged, contact Chromosome 21 Down Syndrome Care Foundation with your reference.",
  unknown: "We could not find a donation for this reference. Please check the link or contact Chromosome 21 Down Syndrome Care Foundation with your Paystack reference.",
  unavailable: "Payment verification is temporarily unavailable. Please try again shortly; your payment has not been lost.",
} as const;

export default async function DonationCallbackPage({ searchParams }: { searchParams: Promise<{ reference?: string | string[]; trxref?: string | string[] }> }) {
  const query = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  const reference = first(query.reference) || first(query.trxref);
  let status: FormStatusState = { text: "", failed: false };
  let donation: DonationRecord | null = null;
  let manageToken: string | null = null;
  let confirmed = false;

  if (!/^c21_[a-f0-9]{32}$/.test(reference)) {
    status = { text: "Open this page from the Paystack return link to see your donation receipt.", failed: true };
  } else {
    const deps = createDonationFlowDeps();
    if (!deps) status = { text: messages.unavailable, failed: true };
    else {
      const outcome = await verifyAndConfirm(reference, sha256(`callback:${reference}`), deps);
      if (outcome.state === "confirmed" || outcome.state === "already_confirmed") {
        donation = outcome.donation;
        confirmed = true;
        const secret = getPaystackSecret();
        manageToken = donation.frequency === "monthly" && secret ? createManageToken(reference, secret) : null;
        status = { text: `Thank you! Your ${donation.frequency === "monthly" ? "monthly " : ""}donation of ${formatMoney(donation.amount_kobo, donation.currency)} was confirmed.`, failed: false };
      } else status = { text: messages[outcome.state], failed: outcome.state !== "pending" };
    }
  }

  return <SiteFrame><main id="main-content" tabIndex={-1} className={`${pageMain} ${statusPage}`}>
    {confirmed && <><span className={statusIcon} aria-hidden="true">✓</span><ClearDonationDraft /></>}
    <p className={`${eyebrow} text-balance break-words`}>{confirmed ? "Thank you for supporting Chromosome 21 Down Syndrome Care Foundation" : "Donation status"}</p>
    <h1>{confirmed ? "Thank you" : "Donation not yet confirmed"}</h1>
    <FormStatus status={status} className={status.failed ? "mx-auto max-w-[560px] font-semibold text-red-700 [[data-theme=dark]_&]:text-red-300" : "mx-auto max-w-[560px] text-(--ink)"} />
    {donation && <DonationAppreciation donation={donation} manageToken={manageToken} />}
    {!confirmed && <p><Link className={buttonClass("primary")} href="/donate">Return to the donation form</Link> <Link className={buttonClass("outline")} href="/">Return Home</Link></p>}
  </main></SiteFrame>;
}
