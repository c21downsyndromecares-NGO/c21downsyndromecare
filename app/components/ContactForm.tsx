"use client";

import { useState, type FormEvent } from "react";
import { TurnstileField } from "./TurnstileField";

export function ContactForm({ kind = "inquiry", programSlug, eventSlug }: { kind?: "inquiry" | "enrollment" | "volunteer" | "event"; programSlug?: string; eventSlug?: string }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/forms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, kind, programSlug, eventSlug, turnstileToken }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "We could not send your message.");
      form.reset();
      setMessage("Thank you. Your message has been received.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not send your message.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="form-card" onSubmit={submit}>
    <p className="form-intro">Please share only the information needed to respond. Do not include medical records or sensitive details about a child.</p>
    <label htmlFor="name">Your name <span aria-hidden="true">*</span></label><input id="name" name="name" autoComplete="name" maxLength={100} required />
    <label htmlFor="email">Email address <span aria-hidden="true">*</span></label><input id="email" name="email" type="email" autoComplete="email" maxLength={254} required />
    <label htmlFor="message">How can we help? <span aria-hidden="true">*</span></label><textarea id="message" name="message" rows={5} maxLength={3000} required />
    <label className="checkbox-row"><input type="checkbox" name="consent" value="true" required /> I agree that C21 Down Syndrome Care may use these details to respond to my request.</label>
    <TurnstileField onToken={setTurnstileToken} />
    <button type="submit" className="button button-primary" disabled={busy || !turnstileToken}>{busy ? "Sending…" : "Send message"}</button>
    <p className="form-status" aria-live="polite" role="status">{message}</p>
  </form>;
}
