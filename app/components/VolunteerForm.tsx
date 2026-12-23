"use client";

import { useState, type FormEvent } from "react";
import { TurnstileField } from "./TurnstileField";

const lines: [string, string][] = [
  ["phone", "Phone"], ["originState", "State of origin"], ["originLga", "LGA of origin"],
  ["residenceState", "State of residence"], ["residenceLga", "LGA of residence"], ["nationality", "Nationality"],
  ["address", "Address"], ["skills", "Skills"], ["motivation", "Motivation"],
];

export function VolunteerForm() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    const body = lines.map(([name, label]) => `${label}: ${text(name) || "—"}`).join("\n");
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/forms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "volunteer", name: text("name"), email: text("email"), message: body, consent: data.get("accuracy") === "true", turnstileToken }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "We could not send your application.");
      if (data.get("newsletter") === "true") {
        await fetch("/api/newsletter", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: text("email"), consent: true, website: "" }),
        }).catch(() => undefined);
      }
      form.reset();
      setMessage("Thank you. Your volunteer application has been received.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not send your application.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="form-card" onSubmit={submit}>
    <p className="form-intro">Please share only the information needed for us to respond. Do not include medical records or sensitive details about a child.</p>
    <div className="volunteer-form-grid">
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
    <label className="checkbox-row"><input type="checkbox" name="accuracy" value="true" required /> I confirm that the information provided is accurate and that C21 Down Syndrome Care may use it to respond to my application.</label>
    <label className="checkbox-row"><input type="checkbox" name="newsletter" value="true" /> I would like to receive C21 Down Syndrome Care email updates.</label>
    <TurnstileField onToken={setTurnstileToken} />
    <button type="submit" className="button button-primary" disabled={busy || !turnstileToken}>{busy ? "Sending…" : "Submit application"}</button>
    <p className="form-status" aria-live="polite" role="status">{message}</p>
  </form>;
}
