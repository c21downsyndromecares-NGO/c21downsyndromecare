"use client";

import { useActionState, useState } from "react";
import {
  defaultEmailTemplate, emailTemplateDefinitions, emailTemplateLimits, renderEmailTemplate, validateEmailTemplate,
  type EmailTemplateKey,
} from "@/lib/email-templates";
import { resetEmailTemplate, saveEmailTemplate, type TemplateActionState } from "./template-actions";
import { buttonClass } from "@/lib/button-classes";
import { checkboxRow, formStatus, formStatusError } from "@/lib/ui-classes";
import { adminMediaCard, adminMediaPublish, adminRecordForm } from "@/lib/admin-classes";

const initialState: TemplateActionState = {};

export function EmailTemplateEditor({ templateKey, saved, canEdit }: {
  templateKey: EmailTemplateKey;
  saved: { subject: string; body: string; enabled: boolean } | null;
  canEdit: boolean;
}) {
  const definition = emailTemplateDefinitions[templateKey];
  const initial = saved ?? { ...defaultEmailTemplate(templateKey), enabled: true };
  const [subject, setSubject] = useState(initial.subject);
  const [body, setBody] = useState(initial.body);
  const [saveState, saveAction, savePending] = useActionState(saveEmailTemplate, initialState);
  const [resetState, resetAction, resetPending] = useActionState(resetEmailTemplate, initialState);
  const validation = validateEmailTemplate(templateKey, subject, body);
  const preview = validation.ok ? renderEmailTemplate(templateKey, validation, definition.sampleValues) : null;

  return <article className={adminMediaCard}>
    <h2>{definition.label}</h2>
    <p>{saved ? (saved.enabled ? "Custom template in use" : "Custom template disabled; built-in wording in use") : "Using built-in wording"} · <code>{templateKey}</code></p>
    <p className={formStatus}>Placeholders: {definition.placeholders.map((name) => `{{${name}}}`).join(", ")}</p>
    <form action={saveAction} className={adminRecordForm}>
      <input type="hidden" name="template_key" value={templateKey} />
      <label htmlFor={`subject-${templateKey}`}>Subject</label>
      <input id={`subject-${templateKey}`} name="subject" value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={emailTemplateLimits.subject} disabled={!canEdit} required />
      <label htmlFor={`body-${templateKey}`}>Message (plain text; blank line starts a new paragraph)</label>
      <textarea id={`body-${templateKey}`} name="body" rows={9} value={body} onChange={(event) => setBody(event.target.value)} maxLength={emailTemplateLimits.body} disabled={!canEdit} required />
      <label className={checkboxRow}><input type="checkbox" name="enabled" defaultChecked={initial.enabled} disabled={!canEdit} /> Use this template when sending</label>
      {!validation.ok && <p role="alert" className={formStatusError}>{validation.error}</p>}
      {canEdit && <button type="submit" className={buttonClass("primary")} disabled={savePending || !validation.ok}>{savePending ? "Saving…" : "Save template"}</button>}
      {saveState.error && <p role="alert" className={formStatusError}>{saveState.error}</p>}
      {saveState.success && <p role="status" className={formStatus}>{saveState.success}</p>}
    </form>
    {canEdit && saved && <form action={resetAction} className={adminMediaPublish}>
      <input type="hidden" name="template_key" value={templateKey} />
      <button type="submit" className={buttonClass("outline")} disabled={resetPending}>{resetPending ? "Resetting…" : "Reset to built-in wording"}</button>
      {resetState.error && <p role="alert" className={formStatusError}>{resetState.error}</p>}
      {resetState.success && <p role="status" className={formStatus}>{resetState.success}</p>}
    </form>}
    <section aria-label={`${definition.label} preview`} className={adminMediaPublish}>
      <h3>Live preview (sample data)</h3>
      {preview ? <>
        <p><strong>Subject:</strong> {preview.subject}</p>
        {preview.text.split(/\n{2,}/).map((paragraph, index) => <p key={index} style={{ whiteSpace: "pre-line" }}>{paragraph.trim()}</p>)}
      </> : <p className={formStatus}>Fix the issue above to see a preview.</p>}
    </section>
  </article>;
}
