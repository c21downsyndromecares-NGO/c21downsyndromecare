"use client";

import { postJson } from "../lib/action-result";
import { FormStatus, emptyStatus, type FormStatusState } from "./FormStatus";
import { useState, type FormEvent } from "react";
import { buttonClass } from "@/lib/button-classes";
import { newsletter } from "@/lib/ui-classes";

export function NewsletterForm() {
  const [message, setMessage] = useState<FormStatusState>(emptyStatus);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setMessage(emptyStatus);
    try {
      const result = await postJson("/api/newsletter", { email: data.get("email"), consent: data.get("consent") === "true", website: data.get("website") }, "We could not complete your subscription.");
      if (!result.ok) { setMessage({ text: result.error, failed: true }); return; }
      form.reset();
      setMessage({ text: "Thank you. Your email is subscribed to Chromosome 21 Down Syndrome Care Foundation updates.", failed: false });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "We could not complete your subscription.", failed: true });
    } finally {
      setBusy(false);
    }
  }

  return <form className={newsletter.form} onSubmit={submit}>
    <label htmlFor="newsletter-email">Email address</label>
    <input id="newsletter-email" name="email" type="email" autoComplete="email" maxLength={254} required />
    <div className={newsletter.honeypot} aria-hidden="true"><label htmlFor="newsletter-website">Leave this field empty</label><input id="newsletter-website" name="website" tabIndex={-1} autoComplete="off" /></div>
    <label className={newsletter.consent}><input name="consent" type="checkbox" value="true" required /> I agree to receive Chromosome 21 Down Syndrome Care Foundation email updates.</label>
    <button className={buttonClass("gold", { extra: "min-h-11!" })} type="submit" disabled={busy}>{busy ? "Subscribing…" : "Subscribe"}</button>
    <FormStatus status={message} className={newsletter.status} />
  </form>;
}
