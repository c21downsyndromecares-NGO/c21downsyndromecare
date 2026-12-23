"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormStatus, emptyStatus, type FormStatusState } from "../components/FormStatus";
import { networkMessage } from "../lib/action-result";
import { grantMediaConsent } from "./media-actions";
import { buttonClass } from "@/lib/button-classes";
import { checkboxRow } from "@/lib/ui-classes";
import { inlineUpload } from "@/lib/admin-classes";

// Not a <form> so it can sit inside other admin forms. Records the consent entry and publishes in one click.
export function ConsentPublish({ mediaId, volunteerId, label }: { mediaId: string; volunteerId?: string; label?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<FormStatusState>(emptyStatus);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  const run = () => start(async () => {
    setStatus(emptyStatus);
    const data = new FormData();
    data.set("id", mediaId); data.set("consent_note", note);
    if (volunteerId) data.set("volunteer_id", volunteerId);
    else { data.set("subject_name", name); if (confirmed) data.set("confirm", "on"); }
    try {
      const result = await grantMediaConsent({}, data);
      if (result.error) return setStatus({ text: result.error, failed: true });
      setStatus({ text: result.success ?? "Done.", failed: false });
      router.refresh();
    } catch { setStatus({ text: networkMessage, failed: true }); }
  });

  if (volunteerId) return <span>
    <button type="button" className={buttonClass("primary", { small: true })} disabled={pending} onClick={run}>{pending ? "Publishing…" : label ?? "Confirm consent & publish portrait"}</button>
    <FormStatus status={status} />
  </span>;

  return <fieldset className={inlineUpload}><legend>Record consent &amp; publish</legend>
    <label htmlFor={`consent-name-${mediaId}`}>Who is pictured (or group name)</label>
    <input id={`consent-name-${mediaId}`} value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
    <label htmlFor={`consent-note-${mediaId}`}>Consent note (optional)</label>
    <input id={`consent-note-${mediaId}`} value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} />
    <label className={checkboxRow}><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> Documented consent to publish this image is on file</label>
    <button type="button" className={buttonClass("primary", { small: true })} disabled={pending} onClick={run}>{pending ? "Publishing…" : label ?? "Record consent & publish"}</button>
    <FormStatus status={status} />
  </fieldset>;
}
