import { currencySymbol, formatMoney } from "./donation-config";

export type AppreciationInput = { reference: string; amount_kobo: number; currency: string; frequency: string };

export function appreciationDetails(donation: AppreciationInput, manageToken: string | null) {
  const monthly = donation.frequency === "monthly";
  const money = formatMoney(donation.amount_kobo, donation.currency);
  return {
    // Always shows the code too, e.g. "₦100 NGN" or "$25 USD".
    amount: currencySymbol(donation.currency) === donation.currency ? money : `${money} ${donation.currency}`,
    typeLabel: monthly ? "Monthly recurring subscription" : "One-time gift",
    cadenceNote: monthly ? "Your gift renews automatically every month, and each renewal appears in Chromosome 21 Down Syndrome Care Foundation's records." : null,
    manageHref: monthly && manageToken ? `/donate/manage?token=${encodeURIComponent(manageToken)}` : null,
    reference: donation.reference,
    badge: "Verified",
  };
}
