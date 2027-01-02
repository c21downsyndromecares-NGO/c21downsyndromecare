// Shared, dependency-free donation rules used by the form, API routes and tests.
export const allCurrencies = ["NGN", "USD", "GHS", "KES", "ZAR", "XOF"] as const;
export type DonationCurrency = (typeof allCurrencies)[number];
export type DonationFrequency = "one-time" | "monthly";
// "bank" is one donor-facing option that groups Paystack's bank_transfer, ussd, bank and qr channels; the donor picks on Paystack's checkout.
export type DonationChannel = "card" | "other" | "apple_pay" | "google_pay" | "bank";
export const donationChannels = ["card", "other"] as const satisfies readonly DonationChannel[];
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
  return valid.length > 0 ? valid : ["NGN", "USD"];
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
// Monthly gifts need Paystack card/recurring support and an allowlisted plan.
export const recurringEnabled = (env: Record<string, string | undefined>) => truthy(env.PAYSTACK_RECURRING_ENABLED);

export type RecurringPlan = { currency: DonationCurrency; amountMinor: number; interval: "monthly"; planCode: string };
export type RecurringOption = Omit<RecurringPlan, "planCode">;

// Each entry is an operator-verified Paystack plan: CURRENCY:monthly:amount-in-minor-units:PLN_code.
export function recurringPlans(env: Record<string, string | undefined>): RecurringPlan[] {
  if (!recurringEnabled(env)) return [];
  const entries = (env.PAYSTACK_RECURRING_PLANS ?? "").split(",").filter((entry) => entry.trim());
  const plans: RecurringPlan[] = [];
  for (const entry of entries) {
    const [currency, interval, amount, planCode, extra] = entry.trim().split(":");
    const amountMinor = Number(amount);
    if (extra !== undefined || !isCurrency(currency) || interval !== "monthly" || !/^[1-9]\d*$/.test(amount ?? "") ||
      !Number.isSafeInteger(amountMinor) || amountMinor % 100 !== 0 || !amountIsValid(currency, amountMinor / 100) ||
      !/^PLN_[A-Za-z0-9]+$/.test(planCode ?? "")) return [];
    if (plans.some((plan) => (plan.currency === currency && plan.amountMinor === amountMinor) || plan.planCode === planCode)) return [];
    plans.push({ currency, interval, amountMinor, planCode });
  }
  return plans;
}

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
  if (preferred === "other" && enabled.includes("other") && currency === bankCurrency) return bank.length > 0 ? [...bank] : [];
  return ["card"];
}

export function effectiveChannel(frequency: DonationFrequency, preferred: DonationChannel, enabled: readonly DonationChannel[] = ["card"], currency: DonationCurrency = "NGN"): DonationChannel {
  if (frequency === "monthly") return "card";
  return preferred === "other" && currency !== bankCurrency ? "card" : preferred;
}

// Donor-facing currency marks for Paystack settlement currencies. Only currencies in PAYSTACK_SUPPORTED_CURRENCIES are offered.
export const currencySymbols: Record<DonationCurrency, string> = { NGN: "₦", USD: "$", GHS: "GH₵", KES: "KSh", ZAR: "R", XOF: "CFA" };
export const currencyNames: Record<DonationCurrency, string> = { NGN: "Naira", USD: "USD", GHS: "Cedi", KES: "Shilling", ZAR: "Rand", XOF: "CFA franc" };
export const currencySymbol = (currency: string) => currencySymbols[currency as DonationCurrency] ?? currency;
export const anyCountryCopy = "Donations from outside Nigeria are processed in USD. Your financial institution converts the charge from your local currency to USD.";

export function formatMoney(minorUnits: number, currency: string): string {
  const value = new Intl.NumberFormat("en", { minimumFractionDigits: minorUnits % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 }).format(minorUnits / 100);
  const symbol = currencySymbols[currency as DonationCurrency];
  return symbol ? `${symbol}${value}` : `${value} ${currency}`;
}
