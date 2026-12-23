// Shared, dependency-free donation rules used by the form, API routes and tests.
export const allCurrencies = ["NGN", "USD", "GHS", "KES", "ZAR", "XOF"] as const;
export type DonationCurrency = (typeof allCurrencies)[number];
export type DonationFrequency = "one-time" | "monthly";
export type DonationChannel = "card" | "apple_pay" | "google_pay";
export const donationChannels: readonly DonationChannel[] = ["card", "apple_pay", "google_pay"];

// Whole major units. Paystack rejects amounts below its own account minimums with a clear error.
export const currencyLimits: Record<DonationCurrency, { min: number; max: number }> = {
  NGN: { min: 100, max: 100_000_000 },
  USD: { min: 2, max: 1_000_000 },
  GHS: { min: 5, max: 5_000_000 },
  KES: { min: 100, max: 100_000_000 },
  ZAR: { min: 20, max: 10_000_000 },
  XOF: { min: 1_000, max: 500_000_000 },
};

export const internationalCardCopy = "Donors from any country can pay with any international Visa, Mastercard or Verve card, whatever its currency. Your issuing bank automatically calculates the exchange rate.";
export const monthlyWalletNote = "Apple Pay and Google Pay are available for one-time donations. Monthly donations use any international or local card so Paystack can renew them automatically.";

export function parseSupportedCurrencies(raw: string | undefined): DonationCurrency[] {
  const requested = (raw ?? "").split(",").map((item) => item.trim().toUpperCase()).filter(Boolean);
  const valid = [...new Set(requested)].filter((item): item is DonationCurrency => (allCurrencies as readonly string[]).includes(item));
  return valid.length > 0 ? valid : ["NGN"];
}

export function isCurrency(value: unknown): value is DonationCurrency {
  return typeof value === "string" && (allCurrencies as readonly string[]).includes(value);
}

export function amountIsValid(currency: DonationCurrency, amount: number): boolean {
  const limits = currencyLimits[currency];
  return Number.isSafeInteger(amount) && amount >= limits.min && amount <= limits.max;
}

export const toMinorUnits = (amount: number) => amount * 100;

// Paystack needs reusable card authorisations for subscriptions, so monthly gifts are card-only.
// Wallets are always sent alongside "card", which Paystack requires.
export function channelsFor(frequency: DonationFrequency, preferred: DonationChannel): DonationChannel[] {
  if (frequency === "monthly") return ["card"];
  const wallets = donationChannels.filter((channel) => channel !== "card");
  return preferred === "card" ? ["card", ...wallets] : ["card", preferred, ...wallets.filter((channel) => channel !== preferred)];
}

export function effectiveChannel(frequency: DonationFrequency, preferred: DonationChannel): DonationChannel {
  return frequency === "monthly" ? "card" : preferred;
}

export function formatMoney(minorUnits: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 2 }).format(minorUnits / 100);
  } catch {
    return `${(minorUnits / 100).toFixed(2)} ${currency}`;
  }
}
