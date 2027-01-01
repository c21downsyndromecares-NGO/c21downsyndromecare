"use client";

import { postJson } from "../lib/action-result";
import { FormStatus, emptyStatus, type FormStatusState } from "./FormStatus";
import { useState, type FormEvent } from "react";
import { TurnstileField } from "./TurnstileField";
import { handleInvalidForm, reportSubmitFailure } from "@/lib/form-feedback";
import { showSiteError } from "@/lib/site-error";
import { buttonClass } from "@/lib/button-classes";
import { checkboxRow, formCard, formIntro } from "@/lib/ui-classes";

const lines: [string, string][] = [
  ["phone", "Phone"], ["originState", "State of origin"], ["originLga", "LGA of origin"],
  ["residenceState", "State of residence"], ["residenceLga", "LGA of residence"], ["nationality", "Nationality"],
  ["address", "Address"], ["skills", "Skills"], ["motivation", "Motivation"],
];

export function VolunteerForm() {
  const [message, setMessage] = useState<FormStatusState>(emptyStatus);
  const [busy, setBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!handleInvalidForm(form, "volunteer-form")) return;
    if (!turnstileToken) { showSiteError({ title: "Spam check not finished", message: "Please wait for the spam-protection check to finish before sending.", actionHint: "It usually takes a few seconds. Reload the page if it doesn’t appear.", key: "volunteer-form" }); return; }
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    const body = lines.map(([name, label]) => `${label}: ${text(name) || "—"}`).join("\n");
    setBusy(true);
    setMessage(emptyStatus);
    try {
      const result = await postJson("/api/forms", { kind: "volunteer", name: text("name"), email: text("email"), message: body, consent: data.get("accuracy") === "true", turnstileToken }, "We could not send your application.");
      if (!result.ok) { setMessage({ text: result.error, failed: true }); reportSubmitFailure(result.error, "volunteer-form"); return; }
      if (data.get("newsletter") === "true") {
        await postJson("/api/newsletter", { email: text("email"), consent: true, website: "" }, "");
      }
      form.reset();
      setMessage({ text: "Thank you. Your volunteer application has been received.", failed: false });
    } catch (error) {
      const text = error instanceof Error ? error.message : "We could not send your application.";
      setMessage({ text, failed: true });
      reportSubmitFailure(text, "volunteer-form");
    } finally {
      setBusy(false);
      setTurnstileReset((value) => value + 1);
    }
  }

  return <form className={formCard} onSubmit={submit} noValidate>
    <p className={formIntro}>Please share only the information needed for us to respond. Do not include medical records or sensitive details about a child.</p>
    <div className="grid grid-cols-1 gap-x-4.5 min-[701px]:grid-cols-2">
      <div><label htmlFor="v-name">Name <span aria-hidden="true">*</span></label><input id="v-name" name="name" autoComplete="name" maxLength={100} required /></div>
      <div><label htmlFor="v-email">Email <span aria-hidden="true">*</span></label><input id="v-email" name="email" type="email" autoComplete="email" maxLength={254} required /></div>
      <div><label htmlFor="v-phone">Phone <span aria-hidden="true">*</span></label><input id="v-phone" name="phone" type="tel" autoComplete="tel" maxLength={30} required /></div>
      <div><label htmlFor="v-nationality">Nationality <span aria-hidden="true">*</span></label><input id="v-nationality" name="nationality" maxLength={60} required /></div>
      <div><label htmlFor="v-origin-state">State of origin</label><input id="v-origin-state" name="originState" maxLength={60} /></div>
      <div><label htmlFor="v-origin-lga">LGA of origin</label><input id="v-origin-lga" name="originLga" maxLength={60} /></div>
      <div><label htmlFor="v-res-state">State of residence</label><input id="v-res-state" name="residenceState" maxLength={60} /></div>
      <div><label htmlFor="v-res-lga">LGA of residence</label><input id="v-res-lga" name="residenceLga" maxLength={60} /></div>
    </div>
    <label htmlFor="v-address">Address</label><input id="v-address" name="address" autoComplete="street-address" maxLength={200} />
    <label htmlFor="v-skills">Skills</label><textarea id="v-skills" name="skills" rows={3} maxLength={500} />
    <label htmlFor="v-motivation">Why would you like to volunteer? <span aria-hidden="true">*</span></label><textarea id="v-motivation" name="motivation" rows={4} maxLength={800} required />
    <label className={checkboxRow}><input type="checkbox" name="accuracy" value="true" required /> I confirm that the information provided is accurate and that Chromosome 21 Down Syndrome Care Foundation may use it to respond to my application.</label>
    <label className={checkboxRow}><input type="checkbox" name="newsletter" value="true" /> I would like to receive Chromosome 21 Down Syndrome Care Foundation email updates.</label>
    <TurnstileField onToken={setTurnstileToken} action="form" resetSignal={turnstileReset} />
    <button type="submit" className={buttonClass("primary", { extra: "mt-4" })} disabled={busy}>{busy ? "Sending…" : "Submit application"}</button>
    <FormStatus status={message} />
  </form>;
}
