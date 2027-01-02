"use client";

import { FormStatus, emptyStatus, type FormStatusState } from "./FormStatus";
import { donationDraftKey } from "./DonationDraft";
import { postJson } from "../lib/action-result";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { BankIcon, MastercardIcon, VerveIcon, VisaIcon } from "./PaymentIcons";
import { TurnstileField } from "./TurnstileField";
import type { DonationTier } from "@/lib/public-content";
import { buttonClass } from "@/lib/button-classes";
import {
  amountIsValid, anyCountryCopy, currencyLimits, currencyNames, currencySymbol, effectiveChannel, formatMoney,
  isCurrency,
  type DonationChannel, type DonationCurrency, type DonationFrequency, type RecurringOption,
} from "@/lib/donation-config";
import { checkboxRow, donate, formIntro } from "@/lib/ui-classes";
import { fieldErrorClasses, focusField, reportSubmitFailure, validateDonationInput, type FieldIssue } from "@/lib/form-feedback";
import { showSiteError } from "@/lib/site-error";

const channelOptions: { id: DonationChannel; label: string; icons: ReactNode }[] = [
  { id: "card", label: "Card", icons: <><VisaIcon /><MastercardIcon /><VerveIcon /></> },
  { id: "other", label: "Other payment options", icons: <BankIcon /> },
];

type Draft = { frequency: DonationFrequency; currency: DonationCurrency; customAmount: string; channel: DonationChannel; fullName: string; email: string; anonymous: boolean };

const subscribeNothing = () => () => undefined;
function readDraft(): string | null {
  try { return window.sessionStorage.getItem(donationDraftKey); } catch { return null; }
}

function parseDraft(raw: string | null, currencies: DonationCurrency[]): Partial<Draft> {
  try {
    const saved = JSON.parse(raw ?? "null") as Partial<Draft> | null;
    if (!saved) return {};
    return {
      frequency: saved.frequency === "one-time" || saved.frequency === "monthly" ? saved.frequency : undefined,
      currency: isCurrency(saved.currency) && currencies.includes(saved.currency) ? saved.currency : undefined,
      customAmount: typeof saved.customAmount === "string" ? saved.customAmount : undefined,
      channel: "card",
      fullName: typeof saved.fullName === "string" ? saved.fullName : undefined,
      email: typeof saved.email === "string" ? saved.email : undefined,
      anonymous: typeof saved.anonymous === "boolean" ? saved.anonymous : undefined,
    };
  } catch { return {}; }
}

// Inputs saved at submit time are restored so a failed or cancelled payment never loses what the donor typed.
export function DonationForm({ tiers, currencies, channels = ["card"], restrictChannels = false, recurringOptions = [] }: { tiers: DonationTier[]; currencies: DonationCurrency[]; channels?: DonationChannel[]; restrictChannels?: boolean; recurringOptions?: RecurringOption[] }) {
  void restrictChannels;
  // Read once per mount: later writes made while submitting must not remount the form.
  const snapshot = useRef<{ raw: string | null } | null>(null);
  const raw = useSyncExternalStore(subscribeNothing, () => (snapshot.current ??= { raw: readDraft() }).raw, () => null);
  return <DonationFormFields key={raw ?? "new"} tiers={tiers} currencies={currencies} channels={channels} recurringOptions={recurringOptions} draft={parseDraft(raw, currencies)} />;
}

function DonationFormFields({ tiers, currencies, channels, recurringOptions, draft }: { tiers: DonationTier[]; currencies: DonationCurrency[]; channels: DonationChannel[]; recurringOptions: RecurringOption[]; draft: Partial<Draft> }) {
  const router = useRouter();
  const [frequency, setFrequency] = useState<DonationFrequency>(() => draft.frequency === "monthly" && recurringOptions.some((plan) => plan.currency === (draft.currency ?? currencies[0] ?? "NGN") && plan.amountMinor === Number(draft.customAmount) * 100) ? "monthly" : "one-time");
  const [currency, setCurrency] = useState<DonationCurrency>(draft.currency ?? currencies[0] ?? "NGN");
  const currencyTiers = useMemo(() => tiers.filter((tier) => tier.currency === currency), [tiers, currency]);
  const [customAmount, setCustomAmount] = useState(() => draft.customAmount ?? (currencyTiers[0] ? String(currencyTiers[0].amount_kobo / 100) : ""));
  const [channel, setChannel] = useState<DonationChannel>("card");
  const [fullName, setFullName] = useState(draft.fullName ?? "");
  const [email, setEmail] = useState(draft.email ?? "");
  const [anonymous, setAnonymous] = useState(draft.anonymous ?? false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<FormStatusState>(emptyStatus);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [issue, setIssue] = useState<FieldIssue | null>(null);
  const invalid = (fieldId: string) => issue?.fieldId === fieldId;

  const amount = Number(customAmount);
  const validAmount = customAmount !== "" && amountIsValid(currency, amount);
  const recurringAmounts = recurringOptions.filter((plan) => plan.currency === currency).map((plan) => formatMoney(plan.amountMinor, currency));
  const recurringAvailable = channel === "card" && recurringOptions.some((plan) => plan.currency === currency && plan.amountMinor === amount * 100);
  const monthly = frequency === "monthly";
  const typed = customAmount !== "" && Number.isFinite(amount) && amount > 0;
  const activeChannel = effectiveChannel(frequency, channel, channels, currency);
  const limits = currencyLimits[currency];
  const amountMessage = customAmount === "" || validAmount ? "" : amount < limits.min ? `The minimum gift is ${formatMoney(limits.min * 100, currency)}.` : amount > limits.max ? `The maximum gift is ${formatMoney(limits.max * 100, currency)}.` : "Enter a whole amount without decimals.";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validateDonationInput({ amountValid: validAmount, amountMessage, email, turnstileToken, turnstileAvailable: Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) });
    if (found) {
      setIssue(found);
      showSiteError({ ...found, key: "donate-form" });
      focusField(found.fieldId);
      return;
    }
    setIssue(null);
    setBusy(true); setNotice(emptyStatus);
    try {
      window.sessionStorage.setItem(donationDraftKey, JSON.stringify({ frequency, currency, customAmount, channel: activeChannel, fullName, email, anonymous } satisfies Draft));
    } catch { /* storage unavailable */ }
    try {
      const result = await postJson<{ authorizationUrl?: string; accessCode?: string; reference?: string }>("/api/donations/initialize", { amount, currency, frequency, channel: activeChannel, anonymous, fullName: fullName.trim() || undefined, email, turnstileToken }, "Donation checkout is not available.");
      const checkout = result.ok ? result.data : null;
      if (!result.ok || !checkout?.authorizationUrl) { const text = result.ok ? "Donation checkout is not available right now." : result.error; setNotice({ text, failed: true }); reportSubmitFailure(text, "donate-form"); return; }
      const goToHostedCheckout = () => window.location.assign(checkout.authorizationUrl!);
      if (!process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || !checkout.accessCode) { goToHostedCheckout(); return; }
      try {
        const { default: PaystackPop } = await import("@paystack/inline-js");
        new PaystackPop().resumeTransaction(checkout.accessCode, {
          onSuccess: (transaction) => router.push(`/donate/callback?reference=${encodeURIComponent(transaction.reference ?? checkout.reference ?? "")}`),
          onCancel: () => { setBusy(false); const text = "Checkout was closed before payment finished. Nothing was charged and your details are still here."; setNotice({ text, failed: true }); showSiteError({ title: "Checkout closed", message: text, actionHint: "Press “Continue to secure payment” when you’re ready to try again.", key: "donate-form" }); },
          onError: goToHostedCheckout,
        });
      } catch { goToHostedCheckout(); }
    } catch (error) {
      const text = error instanceof Error ? error.message : "Donation checkout is not available.";
      setNotice({ text, failed: true });
      reportSubmitFailure(text, "donate-form");
    } finally {
      setBusy(false);
      setTurnstileReset((value) => value + 1);
    }
  }

  return <form className={`${donate.form} max-[1279px]:pr-12`} onSubmit={submit} noValidate>
    <fieldset><legend>How often would you like to give?</legend><div className={donate.grid}><button type="button" className={donate.choice} aria-pressed={!monthly} onClick={() => setFrequency("one-time")}>One-time</button><button type="button" className={`${donate.choice} disabled:cursor-not-allowed disabled:opacity-60`} aria-pressed={monthly} disabled={!recurringAvailable} aria-describedby={!recurringAvailable ? "recurring-unavailable" : undefined} onClick={() => setFrequency("monthly")}>Monthly</button></div>{!recurringAvailable && <p className={`${formIntro} mt-2.5! mb-0`} id="recurring-unavailable" role="status">Monthly giving is unavailable for this currency, amount or payment method. {recurringAmounts.length ? `Available monthly amounts for ${currency}: ${recurringAmounts.join(", ")}. Select card to give monthly.` : "Choose another currency or give one-time."}</p>}</fieldset>
    <fieldset><legend>Currency</legend><div className="grid grid-cols-2 gap-3">{currencies.map((item) => <button type="button" className={donate.choice} key={item} aria-pressed={currency === item} data-currency={item} onClick={() => { if (item !== currency) { setCurrency(item); setCustomAmount(""); setFrequency("one-time"); } }}><span>{currencySymbol(item)}</span> {currencyNames[item]}</button>)}</div>
      {currencies.includes("USD") && <p className={`${formIntro} mt-2.5! mb-0`} id="donation-any-country">{anyCountryCopy}</p>}
    </fieldset>
    {currencyTiers.length > 0 && <fieldset><legend>Choose an amount</legend><div className={donate.grid}>{currencyTiers.map((tier) => <button type="button" className={donate.choice} aria-pressed={customAmount === String(tier.amount_kobo / 100)} key={tier.id} onClick={() => { setCustomAmount(String(tier.amount_kobo / 100)); if (!recurringOptions.some((plan) => plan.currency === currency && plan.amountMinor === tier.amount_kobo)) setFrequency("one-time"); }}>{tier.label} · {formatMoney(tier.amount_kobo, tier.currency)}</button>)}</div></fieldset>}
    <label htmlFor="custom-amount">Amount ({currencySymbol(currency)}{monthly ? " per month" : ""})</label><input id="custom-amount" type="number" min={limits.min} max={limits.max} step="1" inputMode="numeric" value={customAmount} onChange={(event) => { const value = event.target.value; setCustomAmount(value); if (!recurringOptions.some((plan) => plan.currency === currency && plan.amountMinor === Number(value) * 100)) setFrequency("one-time"); setIssue(null); }} placeholder="Enter an amount" className={invalid("custom-amount") ? fieldErrorClasses : undefined} aria-invalid={Boolean(amountMessage) || invalid("custom-amount")} aria-describedby={amountMessage ? "donation-amount-error" : invalid("custom-amount") ? "donation-issue" : undefined} />
    {invalid("custom-amount") && !amountMessage && <p className="mt-1 mb-0 text-[.9rem] font-semibold text-red-700 [[data-theme=dark]_&]:text-red-300" id="donation-issue">{issue!.message}</p>}
    {amountMessage && <p className="mt-1 mb-0 text-[.9rem] font-semibold text-red-700 [[data-theme=dark]_&]:text-red-300" id="donation-amount-error" aria-live="polite">{amountMessage}</p>}
    <fieldset className="mt-5!"><legend>Payment method</legend><div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">{channelOptions.map((option) => {
      const disabled = monthly && option.id !== "card";
      return <button type="button" className={donate.choice} key={option.id} aria-pressed={activeChannel === option.id} disabled={disabled} onClick={() => { setChannel(option.id); if (option.id !== "card") setFrequency("one-time"); }} data-channel={option.id}><span className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1"><span className="font-semibold">{option.label}</span><span className="flex items-center gap-1" aria-hidden="true">{option.icons}</span></span></button>;
    })}</div>
      <ul className={`${formIntro} mt-2.5! list-disc pl-5`} id="donation-channel-help">
        <li>Donors from any country can pay with any international Visa, Mastercard or Verve card, whatever its currency.</li>
        <li>Your issuing bank automatically calculates the exchange rate.</li>
        <li id="donation-monthly-note">Monthly gifts require a card.</li>
      </ul>
    </fieldset>
    <label htmlFor="donor-name">Name (optional)</label><input id="donor-name" name="name" type="text" autoComplete="name" maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} />
    <label htmlFor="donor-email">Email for your receipt</label><input id="donor-email" name="email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => { setEmail(event.target.value); setIssue(null); }} className={invalid("donor-email") ? fieldErrorClasses : undefined} aria-invalid={invalid("donor-email")} aria-describedby={invalid("donor-email") ? "donation-issue" : undefined} />
    {invalid("donor-email") && <p className="mt-1 mb-0 text-[.9rem] font-semibold text-red-700 [[data-theme=dark]_&]:text-red-300" id="donation-issue">{issue!.message}</p>}
    <label className={`${checkboxRow} min-h-11 flex-nowrap!`}><input type="checkbox" checked={anonymous} onChange={(event) => setAnonymous(event.target.checked)} /><span className="min-w-0 flex-1">Keep my name anonymous in public acknowledgements</span></label>
    <TurnstileField onToken={setTurnstileToken} action="donate" resetSignal={turnstileReset} containerId="turnstile-field" highlighted={invalid("turnstile-field")} />
    <div className={donate.summary} data-testid="donation-summary"><span>Your contribution</span><strong aria-live="polite">{typed ? `${formatMoney(Math.round(amount * 100), currency)}${monthly ? " / month" : ""}` : "Enter an amount above"}</strong><small>Payments are processed securely by Paystack. A payment is confirmed only after server-side verification.</small></div>
    <button type="submit" className={buttonClass("gold", { extra: `w-full disabled:border-(--line) disabled:bg-(--surface-soft) disabled:text-(--muted) disabled:opacity-100! ${busy ? "disabled:cursor-wait" : "disabled:cursor-not-allowed"}` })} disabled={busy}>{busy ? "Connecting to Paystack…" : "Continue to secure payment"}</button>
    <FormStatus status={notice} />
    {notice.failed && <p className={formIntro}>Need help? <Link className="inline-flex min-h-11 items-center" href="/contact">Contact the foundation</Link></p>}
    {monthly && <p className={formIntro}>Monthly gifts renew automatically until you cancel. You will get a link to update your card or cancel on your receipt page. <Link href="/donate/verify">Verify a donation</Link>.</p>}
  </form>;
}
