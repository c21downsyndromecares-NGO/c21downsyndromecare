// Shared, dependency-free donation rules used by the form, API routes and tests.
export const allCurrencies = ["NGN", "USD", "GHS", "KES", "ZAR", "XOF"] as const;
export type DonationCurrency = (typeof allCurrencies)[number];
export type DonationFrequency = "one-time" | "monthly";
// "bank" is one donor-facing option that groups Paystack's bank_transfer, ussd, bank and qr channels; the donor picks on Paystack's checkout.
export type DonationChannel = "card" | "apple_pay" | "google_pay" | "bank";
export const donationChannels: readonly DonationChannel[] = ["card", "apple_pay", "google_pay", "bank"];
export const bankChannels = ["bank_transfer", "ussd", "bank", "qr"] as const;
export type BankChannel = (typeof bankChannels)[number];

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

const truthy = (value: string | undefined) => ["1", "true", "yes", "on"].includes((value ?? "").trim().toLowerCase());

// Wallets and bank options stay off until explicitly enabled: sending a channel the Paystack merchant has not activated makes initialisation fail.
// PAYSTACK_ENABLED_CHANNELS (comma-separated: apple_pay, google_pay, bank_transfer, ussd, bank, qr) and/or PAYSTACK_ENABLE_APPLE_PAY / PAYSTACK_ENABLE_GOOGLE_PAY turn them on. "card" is always included.
// Normalises whitespace/casing and removes duplicates and empty entries; unset or empty input means card only.
export const listedChannels = (env: Record<string, string | undefined>) => [...new Set((env.PAYSTACK_ENABLED_CHANNELS ?? "").split(/[,;\s]+/).map((item) => item.trim().toLowerCase()).filter(Boolean))];

// By default no `channels` are sent, so Paystack offers every channel active on the merchant account
// (transfer, bank, USSD, OPay, Zap, card...). PAYSTACK_RESTRICT_CHANNELS=true sends the restricted subset below.
export const restrictChannels = (env: Record<string, string | undefined>) => truthy(env.PAYSTACK_RESTRICT_CHANNELS);
// Monthly gifts need Paystack card/recurring support, so they stay hidden until PAYSTACK_RECURRING_ENABLED=true.
export const recurringEnabled = (env: Record<string, string | undefined>) => truthy(env.PAYSTACK_RECURRING_ENABLED);

export const checkoutMethodsCopy = "Choose how to pay on Paystack's secure checkout: bank transfer, USSD, bank, OPay, Zap or card, depending on the methods Paystack has available.";

export function parseEnabledBankChannels(env: Record<string, string | undefined>): BankChannel[] {
  const listed = listedChannels(env);
  return bankChannels.filter((channel) => listed.includes(channel));
}

export function parseEnabledChannels(env: Record<string, string | undefined>): DonationChannel[] {
  const listed = listedChannels(env);
  const enabled = new Set<DonationChannel>(["card"]);
  if (listed.includes("apple_pay") || truthy(env.PAYSTACK_ENABLE_APPLE_PAY)) enabled.add("apple_pay");
  if (listed.includes("google_pay") || truthy(env.PAYSTACK_ENABLE_GOOGLE_PAY)) enabled.add("google_pay");
  if (parseEnabledBankChannels(env).length > 0) enabled.add("bank");
  return donationChannels.filter((channel) => enabled.has(channel));
}

// Paystack's bank_transfer, USSD and bank options only work for naira.
export const bankCurrency: DonationCurrency = "NGN";

// Paystack needs reusable card authorisations for subscriptions, so monthly gifts are card-only.
// Wallets are only sent when enabled, and always alongside "card", which Paystack requires.
// The grouped bank option sends only the enabled bank channels so the donor chooses one on Paystack's checkout.
export function channelsFor(
  frequency: DonationFrequency, preferred: DonationChannel, enabled: readonly DonationChannel[] = ["card"],
  bank: readonly BankChannel[] = [], currency: DonationCurrency = "NGN",
): string[] {
  if (frequency === "monthly") return ["card"];
  if (preferred === "bank" && enabled.includes("bank") && bank.length > 0 && currency === bankCurrency) return [...bank];
  const wallets = donationChannels.filter((channel) => (channel === "apple_pay" || channel === "google_pay") && enabled.includes(channel));
  if ((preferred === "apple_pay" || preferred === "google_pay") && wallets.includes(preferred)) return ["card", preferred, ...wallets.filter((channel) => channel !== preferred)];
  return ["card", ...wallets];
}

export function effectiveChannel(frequency: DonationFrequency, preferred: DonationChannel, enabled: readonly DonationChannel[] = ["card"], currency: DonationCurrency = "NGN"): DonationChannel {
  if (frequency === "monthly" || !enabled.includes(preferred)) return "card";
  return preferred === "bank" && currency !== bankCurrency ? "card" : preferred;
}

// Donor-facing currency marks for Paystack settlement currencies. Only currencies in PAYSTACK_SUPPORTED_CURRENCIES are offered.
export const currencySymbols: Record<DonationCurrency, string> = { NGN: "₦", USD: "$", GHS: "GH₵", KES: "KSh", ZAR: "R", XOF: "CFA" };
export const currencyNames: Record<DonationCurrency, string> = { NGN: "Naira", USD: "US dollar", GHS: "Cedi", KES: "Shilling", ZAR: "Rand", XOF: "CFA franc" };
export const currencySymbol = (currency: string) => currencySymbols[currency as DonationCurrency] ?? currency;
export const anyCountryCopy = "Giving from the UK, Europe, or anywhere else? Pay with any international Visa, Mastercard, or Verve card—your issuing bank converts from your local currency automatically.";

export function formatMoney(minorUnits: number, currency: string): string {
  const value = new Intl.NumberFormat("en", { minimumFractionDigits: minorUnits % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 }).format(minorUnits / 100);
  const symbol = currencySymbols[currency as DonationCurrency];
  return symbol ? `${symbol}${value}` : `${value} ${currency}`;
}
