"use client";

import { FormStatus, emptyStatus, type FormStatusState } from "./FormStatus";
import { postJson } from "../lib/action-result";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { TurnstileField } from "./TurnstileField";
import type { DonationPlan, DonationTier } from "@/lib/public-content";
import { buttonClass } from "@/lib/button-classes";
import { checkboxRow, donate, formIntro } from "@/lib/ui-classes";

const formatNaira = (amount: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(amount);

export function DonationForm({ tiers, plans }: { tiers: DonationTier[]; plans: DonationPlan[] }) {
  const [amount, setAmount] = useState(tiers[0] ? tiers[0].amount_kobo / 100 : 0);
  const [customAmount, setCustomAmount] = useState("");
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [frequency, setFrequency] = useState<"one-time" | "monthly">("one-time");
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<FormStatusState>(emptyStatus);
  const [turnstileToken, setTurnstileToken] = useState("");
  const selectedPlan = plans.find((plan) => plan.id === planId);
  const effectiveAmount = useMemo(() => frequency === "monthly"
    ? (selectedPlan?.amount_kobo ?? 0) / 100
    : customAmount ? Number(customAmount) : amount, [amount, customAmount, frequency, selectedPlan]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!Number.isSafeInteger(effectiveAmount) || effectiveAmount < 100 || effectiveAmount > 100_000_000) {
      setNotice({ text: "Enter a whole amount between ₦100 and ₦100,000,000.", failed: true });
      return;
    }
    setBusy(true); setNotice(emptyStatus);
    try {
      const result = await postJson<{ authorizationUrl?: string }>("/api/donations/initialize", { amount: effectiveAmount, frequency, planId: frequency === "monthly" ? planId : undefined, anonymous, email: new FormData(event.currentTarget).get("email"), turnstileToken }, "Donation checkout is not available.");
      if (!result.ok || !result.data?.authorizationUrl) { setNotice({ text: result.ok ? "Donation checkout is not available right now." : result.error, failed: true }); return; }
      window.location.assign(result.data.authorizationUrl);
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "Donation checkout is not available.", failed: true });
    } finally {
      setBusy(false);
    }
  }

  return <form className={donate.form} onSubmit={submit}>
    <fieldset><legend>How often would you like to give?</legend><div className={donate.grid}><button type="button" className={donate.choice} aria-pressed={frequency === "one-time"} onClick={() => setFrequency("one-time")}>One-time</button><button type="button" className={donate.choice} aria-pressed={frequency === "monthly"} disabled={plans.length === 0} onClick={() => { if (plans.length) { setFrequency("monthly"); setCustomAmount(""); } }}>Monthly</button></div></fieldset>
    {frequency === "monthly" ? <fieldset><legend>Choose an approved monthly plan</legend><div className={donate.grid}>{plans.map((plan) => <button type="button" className={donate.choice} aria-pressed={planId === plan.id} key={plan.id} onClick={() => setPlanId(plan.id)}>{plan.name} · {formatNaira(plan.amount_kobo / 100)} / month</button>)}</div></fieldset>
      : <>{tiers.length > 0 && <fieldset><legend>Choose an amount</legend><div className={donate.grid}>{tiers.map((tier) => <button type="button" className={donate.choice} aria-pressed={amount === tier.amount_kobo / 100 && !customAmount} key={tier.id} onClick={() => { setAmount(tier.amount_kobo / 100); setCustomAmount(""); }}>{tier.label} · {formatNaira(tier.amount_kobo / 100)}</button>)}</div></fieldset>}
        <label htmlFor="custom-amount">Custom amount (NGN)</label><input id="custom-amount" type="number" min="100" max="100000000" step="1" inputMode="numeric" value={customAmount} onChange={(event) => setCustomAmount(event.target.value)} placeholder="Enter an amount" /></>}
    <label htmlFor="donor-email">Email for your receipt</label><input id="donor-email" name="email" type="email" autoComplete="email" maxLength={254} required />
    <label className={checkboxRow}><input type="checkbox" checked={anonymous} onChange={(event) => setAnonymous(event.target.checked)} /> Keep my name anonymous in public acknowledgements</label>
    <TurnstileField onToken={setTurnstileToken} />
    <div className={donate.summary}><span>{frequency === "monthly" ? "Monthly contribution" : "Your contribution"}</span><strong>{effectiveAmount > 0 ? formatNaira(effectiveAmount) : "Select an amount"}</strong><small>Payments are processed securely by Paystack. A payment is confirmed only after server-side verification.</small></div>
    <button type="submit" className={buttonClass("gold", { extra: "w-full" })} disabled={busy || !turnstileToken || !effectiveAmount}>{busy ? "Connecting to Paystack…" : "Continue to secure payment"}</button>
    <FormStatus status={notice} />
    {frequency === "monthly" && <p className={formIntro}>Monthly payments are recurring and can be cancelled with Paystack using the subscription email instructions. <Link href="/donate/verify">Verify a donation</Link>.</p>}
    {frequency === "one-time" && tiers.length === 0 && <p className={formIntro}>No fixed donation tiers are published. You may enter a custom one-time amount.</p>}
    {plans.length === 0 && <p className={formIntro}>Monthly plans are not currently available. <Link href="/donate/verify">Verify a donation</Link>.</p>}
  </form>;
}
