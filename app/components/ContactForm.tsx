"use client";

import { postJson } from "../lib/action-result";
import { FormStatus, emptyStatus, type FormStatusState } from "./FormStatus";
import { useState, type FormEvent } from "react";
import { TurnstileField } from "./TurnstileField";
import { handleInvalidForm, reportSubmitFailure } from "@/lib/form-feedback";
import { showSiteError } from "@/lib/site-error";
import { buttonClass } from "@/lib/button-classes";
import { checkboxRow, formCard, formIntro } from "@/lib/ui-classes";

export function ContactForm({ kind = "inquiry", programSlug, eventSlug }: { kind?: "inquiry" | "enrollment" | "volunteer" | "event"; programSlug?: string; eventSlug?: string }) {
  const [message, setMessage] = useState<FormStatusState>(emptyStatus);
  const [busy, setBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!handleInvalidForm(form, "contact-form")) return;
    if (!turnstileToken) { showSiteError({ title: "Spam check not finished", message: "Please wait for the spam-protection check to finish before sending.", actionHint: "It usually takes a few seconds. Reload the page if it doesn’t appear.", key: "contact-form" }); return; }
    const values = Object.fromEntries(new FormData(form).entries());
    setBusy(true);
    setMessage(emptyStatus);
    try {
      const result = await postJson("/api/forms", { ...values, kind, programSlug, eventSlug, turnstileToken }, "We could not send your message.");
      if (!result.ok) { setMessage({ text: result.error, failed: true }); reportSubmitFailure(result.error, "contact-form"); return; }
      form.reset();
      setMessage({ text: "Thank you. Your message has been received.", failed: false });
    } finally {
      setBusy(false);
      setTurnstileReset((value) => value + 1);
    }
  }

  return <form className={formCard} onSubmit={submit} noValidate>
    <p className={formIntro}>Please share only the information needed to respond. Do not include medical records or sensitive details about a child.</p>
    <label htmlFor="name">Your name <span aria-hidden="true">*</span></label><input id="name" name="name" autoComplete="name" maxLength={100} required />
    <label htmlFor="email">Email address <span aria-hidden="true">*</span></label><input id="email" name="email" type="email" autoComplete="email" maxLength={254} required />
    <label htmlFor="message">How can we help? <span aria-hidden="true">*</span></label><textarea id="message" name="message" rows={5} maxLength={3000} required />
    <label className={checkboxRow}><input type="checkbox" name="consent" value="true" required /> I agree that Chromosome 21 Down Syndrome Care Foundation may use these details to respond to my request.</label>
    <TurnstileField onToken={setTurnstileToken} action="form" resetSignal={turnstileReset} />
    <button type="submit" className={buttonClass("primary", { extra: "mt-4" })} disabled={busy}>{busy ? "Sending…" : "Send message"}</button>
    <FormStatus status={message} />
  </form>;
}
