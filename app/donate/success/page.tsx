import Link from "next/link";
import { ClearDonationDraft } from "@/components/DonationDraft";
import { FormStatus, type FormStatusState } from "@/components/FormStatus";
import { SiteFrame } from "@/components/SiteFrame";
import { buttonClass } from "@/lib/button-classes";
import { currencySymbol, formatMoney } from "@/lib/donation-config";
import { sha256, verifyAndConfirm, type DonationRecord } from "@/lib/donation-flow";
import { createDonationFlowDeps, getPaystackSecret } from "@/lib/donation-service.server";
import { createManageToken } from "@/lib/manage-token";
import { eyebrow } from "@/lib/ui-classes";
import { pageMain, statusIcon, statusPage } from "@/lib/page-classes";

export const metadata = { title: "Donation status" };
export const dynamic = "force-dynamic";

const channelLabels: Record<string, string> = { card: "Card", apple_pay: "Apple Pay", google_pay: "Google Pay", bank: "Bank / Transfer / USSD", bank_transfer: "Bank transfer", ussd: "USSD", qr: "QR" };
const messages = {
  pending: "Paystack has not confirmed this payment yet. Please check again in a minute; nothing has been recorded as received.",
  failed: "The payment was not completed and you have not been charged by C21. Your details are saved in this browser, so you can try again.",
  mismatch: "We could not match this payment to your donation, so it was not confirmed. If you were charged, contact C21 with your reference.",
  unknown: "We could not find a donation for this reference. Please check the link or contact C21 with your Paystack reference.",
  unavailable: "Payment verification is temporarily unavailable. Please try again shortly; your payment has not been lost.",
} as const;

function Receipt({ donation, manageToken }: { donation: DonationRecord; manageToken: string | null }) {
  const monthly = donation.frequency === "monthly";
  const rows: [string, string][] = [
    ["Reference", donation.reference],
    ["Amount", formatMoney(donation.amount_kobo, donation.currency)],
    ["Charge currency", `${currencySymbol(donation.currency)} (${donation.currency})`],
    ["Frequency", monthly ? "Monthly (automatic renewal)" : "One-time"],
    ["Payment method", channelLabels[donation.channel ?? ""] ?? "Card"],
    ["Public acknowledgement", donation.public_anonymous ? "Anonymous" : "Named"],
  ];
  return <>
    <dl className="mx-auto mt-6 grid max-w-[480px] grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg bg-(--surface-soft) p-5 text-left [&_dd]:m-0 [&_dd]:break-all [&_dt]:font-bold">
      {rows.map(([label, value]) => <div key={label} className="col-span-full grid grid-cols-subgrid"><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    {monthly && <p>Your gift renews automatically every month and each renewal appears in C21&apos;s records. You can update your card or cancel at any time{manageToken ? <> from <Link href={`/donate/manage?token=${encodeURIComponent(manageToken)}`}>your subscription page</Link></> : ""}.</p>}
  </>;
}

export default async function DonationSuccessPage({ searchParams }: { searchParams: Promise<{ reference?: string; trxref?: string }> }) {
  const query = await searchParams;
  const reference = (query.reference ?? query.trxref ?? "").trim();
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

  return <SiteFrame><main id="main" className={`${pageMain} ${statusPage}`}>
    {confirmed && <><span className={statusIcon} aria-hidden="true">✓</span><ClearDonationDraft /></>}
    <p className={eyebrow}>{confirmed ? "Thank you for supporting C21" : "Donation status"}</p>
    <h1>{confirmed ? "Donation confirmed" : "Donation not yet confirmed"}</h1>
    <FormStatus status={status} className={status.failed ? "mx-auto max-w-[560px] font-semibold text-red-700 [[data-theme=dark]_&]:text-red-300" : "mx-auto max-w-[560px] text-(--ink)"} />
    {donation && <Receipt donation={donation} manageToken={manageToken} />}
    <p><Link className={buttonClass("primary")} href={confirmed ? "/" : "/donate"}>{confirmed ? "Back to home" : "Return to the donation form"}</Link></p>
  </main></SiteFrame>;
}
