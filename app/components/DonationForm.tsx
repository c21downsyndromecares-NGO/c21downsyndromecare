"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { TurnstileField } from "./TurnstileField";
import type { DonationTier } from "@/lib/public-content";

const formatNaira = (amount: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(amount);

export function DonationForm({ tiers }: { tiers: DonationTier[] }) {
  const [amount, setAmount] = useState(tiers[0] ? tiers[0].amount_kobo / 100 : 0);
  const [customAmount, setCustomAmount] = useState("");
  const [frequency, setFrequency] = useState<"one-time" | "monthly">("one-time");
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const effectiveAmount = useMemo(() => customAmount ? Number(customAmount) : amount, [amount, customAmount]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!Number.isSafeInteger(effectiveAmount) || effectiveAmount < 100 || effectiveAmount > 100_000_000) {
      setNotice("Enter a whole amount between ₦100 and ₦100,000,000.");
      return;
    }
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/donations/initialize", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: effectiveAmount, frequency, anonymous, email: new FormData(event.currentTarget).get("email"), turnstileToken }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Donation checkout is not available.");
      window.location.assign(body.authorizationUrl);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Donation checkout is not available.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="donation-form" onSubmit={submit}>
    <fieldset><legend>How often would you like to give?</legend><div className="segmented"><button type="button" aria-pressed={frequency === "one-time"} onClick={() => setFrequency("one-time")}>One-time</button><button type="button" aria-pressed={frequency === "monthly"} onClick={() => setFrequency("monthly")}>Monthly</button></div></fieldset>
    {tiers.length > 0 && <fieldset><legend>Choose an amount</legend><div className="amount-grid">{tiers.map((tier) => <button type="button" className={`amount-button ${amount === tier.amount_kobo / 100 && !customAmount ? "selected" : ""}`} key={tier.id} onClick={() => { setAmount(tier.amount_kobo / 100); setCustomAmount(""); }}>{tier.label} · {formatNaira(tier.amount_kobo / 100)}</button>)}</div></fieldset>}
    <label htmlFor="custom-amount">Custom amount (NGN)</label><input id="custom-amount" type="number" min="100" max="100000000" step="1" inputMode="numeric" value={customAmount} onChange={(event) => setCustomAmount(event.target.value)} placeholder="Enter an amount" />
    <label htmlFor="donor-email">Email for your receipt</label><input id="donor-email" name="email" type="email" autoComplete="email" maxLength={254} required />
    <label className="checkbox-row"><input type="checkbox" checked={anonymous} onChange={(event) => setAnonymous(event.target.checked)} /> Keep my name anonymous in public acknowledgements</label>
    <TurnstileField onToken={setTurnstileToken} />
    <div className="payment-summary"><span>{frequency === "monthly" ? "Monthly contribution" : "Your contribution"}</span><strong>{effectiveAmount > 0 ? formatNaira(effectiveAmount) : "Select an amount"}</strong><small>Payments are processed securely by Paystack. A payment is confirmed only after server-side verification.</small></div>
    <button type="submit" className="button button-gold donate-submit" disabled={busy || !turnstileToken || !effectiveAmount}>{busy ? "Connecting to Paystack…" : "Continue to secure payment"}</button>
    <p className="form-status" aria-live="polite" role="status">{notice}</p>
    {frequency === "monthly" && <p className="form-intro">Monthly giving is not enabled yet. Choose one-time giving to continue. <Link href="/donate/verify">Verify a donation</Link>.</p>}
    <p className="form-intro">Donation tiers appear when configured by C21. <Link href="/donate/verify">Verify a donation</Link>.</p>
  </form>;
}
