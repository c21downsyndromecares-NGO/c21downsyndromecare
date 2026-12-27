"use client";

import { FormStatus, emptyStatus, type FormStatusState } from "./FormStatus";
import { donationDraftKey } from "./DonationDraft";
import { postJson } from "../lib/action-result";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { ApplePayIcon, BankIcon, GooglePayIcon, MastercardIcon, VerveIcon, VisaIcon } from "./PaymentIcons";
import { TurnstileField } from "./TurnstileField";
import type { DonationTier } from "@/lib/public-content";
import { buttonClass } from "@/lib/button-classes";
import {
  amountIsValid, anyCountryCopy, bankCurrency, currencyLimits, currencyNames, currencySymbol, effectiveChannel, formatMoney,
  checkoutMethodsCopy, internationalCardCopy, isCurrency, monthlyWalletNote,
  type DonationChannel, type DonationCurrency, type DonationFrequency,
} from "@/lib/donation-config";
import { checkboxRow, donate, formIntro } from "@/lib/ui-classes";

const channelOptions: { id: DonationChannel; label: string; icons: ReactNode }[] = [
  { id: "card", label: "Card", icons: <><VisaIcon /><MastercardIcon /><VerveIcon /></> },
  { id: "apple_pay", label: "Apple Pay", icons: <ApplePayIcon /> },
  { id: "google_pay", label: "Google Pay", icons: <GooglePayIcon /> },
  { id: "bank", label: "Bank, transfer or USSD", icons: <BankIcon /> },
];

type Draft = { frequency: DonationFrequency; currency: DonationCurrency; customAmount: string; channel: DonationChannel; fullName: string; email: string; anonymous: boolean };

const subscribeNothing = () => () => undefined;
function readDraft(): string | null {
  try { return window.sessionStorage.getItem(donationDraftKey); } catch { return null; }
}

function parseDraft(raw: string | null, currencies: DonationCurrency[], channels: DonationChannel[]): Partial<Draft> {
  try {
    const saved = JSON.parse(raw ?? "null") as Partial<Draft> | null;
    if (!saved) return {};
    return {
      frequency: saved.frequency === "one-time" || saved.frequency === "monthly" ? saved.frequency : undefined,
      currency: isCurrency(saved.currency) && currencies.includes(saved.currency) ? saved.currency : undefined,
      customAmount: typeof saved.customAmount === "string" ? saved.customAmount : undefined,
      channel: saved.channel && channels.includes(saved.channel) ? saved.channel : undefined,
      fullName: typeof saved.fullName === "string" ? saved.fullName : undefined,
      email: typeof saved.email === "string" ? saved.email : undefined,
      anonymous: typeof saved.anonymous === "boolean" ? saved.anonymous : undefined,
    };
  } catch { return {}; }
}

// Inputs saved at submit time are restored so a failed or cancelled payment never loses what the donor typed.
export function DonationForm({ tiers, currencies, channels = ["card"], restrictChannels = false, recurringEnabled = false }: { tiers: DonationTier[]; currencies: DonationCurrency[]; channels?: DonationChannel[]; restrictChannels?: boolean; recurringEnabled?: boolean }) {
  // Read once per mount: later writes made while submitting must not remount the form.
  const snapshot = useRef<{ raw: string | null } | null>(null);
  const raw = useSyncExternalStore(subscribeNothing, () => (snapshot.current ??= { raw: readDraft() }).raw, () => null);
  return <DonationFormFields key={raw ?? "new"} tiers={tiers} currencies={currencies} channels={channels} restrictChannels={restrictChannels} recurringEnabled={recurringEnabled} draft={parseDraft(raw, currencies, channels)} />;
}

function DonationFormFields({ tiers, currencies, channels, restrictChannels, recurringEnabled, draft }: { tiers: DonationTier[]; currencies: DonationCurrency[]; channels: DonationChannel[]; restrictChannels: boolean; recurringEnabled: boolean; draft: Partial<Draft> }) {
  const router = useRouter();
  const [frequency, setFrequency] = useState<DonationFrequency>(draft.frequency ?? "one-time");
  const [currency, setCurrency] = useState<DonationCurrency>(draft.currency ?? currencies[0] ?? "NGN");
  const currencyTiers = useMemo(() => tiers.filter((tier) => tier.currency === currency), [tiers, currency]);
  const [customAmount, setCustomAmount] = useState(() => draft.customAmount ?? (currencyTiers[0] ? String(currencyTiers[0].amount_kobo / 100) : ""));
  const [channel, setChannel] = useState<DonationChannel>(draft.channel ?? "card");
  const [fullName, setFullName] = useState(draft.fullName ?? "");
  const [email, setEmail] = useState(draft.email ?? "");
  const [anonymous, setAnonymous] = useState(draft.anonymous ?? false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<FormStatusState>(emptyStatus);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);

  const amount = Number(customAmount);
  const validAmount = customAmount !== "" && amountIsValid(currency, amount);
  const monthly = frequency === "monthly";
  useEffect(() => {
    if (monthly || currency === "USD") setChannel("card");
  }, [monthly, currency]);
  const typed = customAmount !== "" && Number.isFinite(amount) && amount > 0;
  const activeChannel = effectiveChannel(frequency, channel, restrictChannels ? channels : ["card"], currency);
  const limits = currencyLimits[currency];
  const amountMessage = !typed || validAmount ? "" : amount < limits.min ? `The minimum gift is ${formatMoney(limits.min * 100, currency)}.` : amount > limits.max ? `The maximum gift is ${formatMoney(limits.max * 100, currency)}.` : "Enter a whole amount without decimals.";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validAmount) {
      setNotice({ text: `Enter a whole amount between ${formatMoney(limits.min * 100, currency)} and ${formatMoney(limits.max * 100, currency)}.`, failed: true });
      return;
    }
    setBusy(true); setNotice(emptyStatus);
    try {
      window.sessionStorage.setItem(donationDraftKey, JSON.stringify({ frequency, currency, customAmount, channel, fullName, email, anonymous } satisfies Draft));
    } catch { /* storage unavailable */ }
    try {
      const result = await postJson<{ authorizationUrl?: string; accessCode?: string; reference?: string }>("/api/donations/initialize", { amount, currency, frequency, channel: activeChannel, anonymous, fullName: fullName.trim() || undefined, email, turnstileToken }, "Donation checkout is not available.");
      const checkout = result.ok ? result.data : null;
      if (!result.ok || !checkout?.authorizationUrl) { setNotice({ text: result.ok ? "Donation checkout is not available right now." : result.error, failed: true }); return; }
      const goToHostedCheckout = () => window.location.assign(checkout.authorizationUrl!);
      if (!process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || !checkout.accessCode) { goToHostedCheckout(); return; }
      try {
        const { default: PaystackPop } = await import("@paystack/inline-js");
        new PaystackPop().resumeTransaction(checkout.accessCode, {
          onSuccess: (transaction) => router.push(`/donate/callback?reference=${encodeURIComponent(transaction.reference ?? checkout.reference ?? "")}`),
          onCancel: () => { setBusy(false); setNotice({ text: "Checkout was closed before payment finished. Nothing was charged and your details are still here.", failed: true }); },
          onError: goToHostedCheckout,
        });
      } catch { goToHostedCheckout(); }
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "Donation checkout is not available.", failed: true });
    } finally {
      setBusy(false);
      setTurnstileReset((value) => value + 1);
    }
  }

  return <form className={donate.form} onSubmit={submit}>
    <fieldset><legend>How often would you like to give?</legend><div className={donate.grid}><button type="button" className={donate.choice} aria-pressed={!monthly} onClick={() => setFrequency("one-time")}>One-time</button><button type="button" className={donate.choice} aria-pressed={monthly} onClick={() => setFrequency("monthly")}>Monthly</button></div></fieldset>
    <fieldset><legend>Currency</legend><div className="grid grid-cols-2 gap-2.5">{currencies.map((item) => <button type="button" className={donate.choice} key={item} aria-pressed={currency === item} data-currency={item} onClick={() => { if (item !== currency) { setCurrency(item); setCustomAmount(""); } }}><span>{currencySymbol(item)}</span> {currencyNames[item]}</button>)}</div>
      {currencies.includes("USD") && <p className={formIntro} id="donation-any-country">{anyCountryCopy}</p>}
    </fieldset>
    {currencyTiers.length > 0 && <fieldset><legend>Choose an amount</legend><div className={donate.grid}>{currencyTiers.map((tier) => <button type="button" className={donate.choice} aria-pressed={customAmount === String(tier.amount_kobo / 100)} key={tier.id} onClick={() => setCustomAmount(String(tier.amount_kobo / 100))}>{tier.label} · {formatMoney(tier.amount_kobo, tier.currency)}</button>)}</div></fieldset>}
    <label htmlFor="custom-amount">{currencyTiers.length > 0 ? "Or enter another amount" : "Amount"} ({currencySymbol(currency)} {currency}{monthly ? " per month" : ""})</label><input id="custom-amount" type="number" min={limits.min} max={limits.max} step="1" inputMode="numeric" value={customAmount} onChange={(event) => setCustomAmount(event.target.value)} placeholder="Enter an amount" />
    <fieldset className="mt-5!"><legend>Payment method</legend><div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">{channelOptions.map((option) => {
      const unavailableByConfiguration = option.id !== "card" && !channels.includes(option.id);
      const disabled = unavailableByConfiguration || (monthly && option.id !== "card") || (option.id === "bank" && currency !== bankCurrency);
      return <button type="button" className={donate.choice} key={option.id} aria-pressed={activeChannel === option.id} disabled={disabled} onClick={() => setChannel(option.id)} data-channel={option.id}><span className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1"><span className="font-semibold">{option.label}</span><span className="flex items-center gap-1" aria-hidden="true">{option.icons}</span></span></button>;
    })}</div>
      <p className={formIntro} id="donation-channel-help">{internationalCardCopy}</p>
      {monthly && channels.length > 1 && <p className={formIntro} id="donation-monthly-note">{monthlyWalletNote}</p>}
      {!monthly && channels.includes("bank") && currency !== bankCurrency && <p className={formIntro} id="donation-bank-note">Bank, transfer and USSD are available for naira (₦) gifts only. On Paystack&apos;s checkout you pick the option you prefer.</p>}
      {!restrictChannels && <p className={formIntro} id="donation-checkout-methods" data-testid="checkout-methods">{checkoutMethodsCopy}</p>}
    </fieldset>
    <label htmlFor="donor-name">Name (optional)</label><input id="donor-name" name="name" type="text" autoComplete="name" maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} />
    <label htmlFor="donor-email">Email for your receipt</label><input id="donor-email" name="email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} />
    <label className={checkboxRow}><input type="checkbox" checked={anonymous} onChange={(event) => setAnonymous(event.target.checked)} /> Keep my name anonymous in public acknowledgements</label>
    <TurnstileField onToken={setTurnstileToken} action="donate" resetSignal={turnstileReset} />
    <div className={donate.summary}><span>{monthly ? "Monthly contribution" : "Your contribution"}</span><strong aria-live="polite">{typed ? formatMoney(Math.round(amount * 100), currency) : "Select an amount"}</strong>{amountMessage && <small className="font-semibold text-red-700 [[data-theme=dark]_&]:text-red-300" id="donation-amount-error">{amountMessage}</small>}<small>Payments are processed securely by Paystack. A payment is confirmed only after server-side verification.</small></div>
    <button type="submit" className={buttonClass("gold", { extra: "w-full" })} disabled={busy || !turnstileToken || !validAmount}>{busy ? "Connecting to Paystack…" : "Continue to secure payment"}</button>
    <FormStatus status={notice} />
    {monthly && <p className={formIntro}>Monthly gifts renew automatically until you cancel. You will get a link to update your card or cancel on your receipt page. <Link href="/donate/verify">Verify a donation</Link>.</p>}
  </form>;
}
