"use client";

import { useState, type FormEvent } from "react";

export function NewsletterForm() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: data.get("email"),
          consent: data.get("consent") === "true",
          website: data.get("website"),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "We could not complete your subscription.");
      form.reset();
      setMessage("Thank you. Your email is subscribed to C21 Down Syndrome Care updates.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not complete your subscription.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="newsletter-form" onSubmit={submit}>
    <label htmlFor="newsletter-email">Email address</label>
    <input id="newsletter-email" name="email" type="email" autoComplete="email" maxLength={254} required />
    <div className="newsletter-honeypot" aria-hidden="true"><label htmlFor="newsletter-website">Leave this field empty</label><input id="newsletter-website" name="website" tabIndex={-1} autoComplete="off" /></div>
    <label className="newsletter-consent"><input name="consent" type="checkbox" value="true" required /> I agree to receive C21 Down Syndrome Care email updates.</label>
    <button className="button button-gold" type="submit" disabled={busy}>{busy ? "Subscribing…" : "Subscribe"}</button>
    <p className="newsletter-status" role="status" aria-live="polite">{message}</p>
  </form>;
}
