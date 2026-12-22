"use client";

import { useActionState } from "react";
import { saveMediaConsent, setMediaPublished, uploadMedia, type AdminAuthState } from "./actions";

const initialState: AdminAuthState = {};

export function AdminMediaUpload() {
  const [state, action, pending] = useActionState(uploadMedia, initialState);
  return <form action={action} className="form-card admin-record-form">
    <h2>Upload an image</h2>
    <p>JPEG, PNG or WebP; maximum 5 MB. Uploads are private until consent is checked and an authorised editor publishes them.</p>
    <label htmlFor="media-file">Image file</label><input id="media-file" name="file" type="file" accept="image/jpeg,image/png,image/webp" required />
    <label htmlFor="media-alt">Alternative text</label><input id="media-alt" name="alt_text" maxLength={300} />
    <label htmlFor="media-caption">Caption</label><input id="media-caption" name="caption" maxLength={500} />
    <label className="checkbox-row"><input type="checkbox" name="decorative" /> Decorative image (no informative alt text)</label>
    <button className="button button-primary" type="submit" disabled={pending}>{pending ? "Uploading…" : "Upload privately"}</button>
    {state.error && <p className="form-status" role="alert">{state.error}</p>}
    {state.success && <p className="form-status" role="status">{state.success}</p>}
  </form>;
}

export function AdminMediaItem({ record }: { record: Record<string, unknown> }) {
  const [metadataState, metadataAction, metadataPending] = useActionState(saveMediaConsent, initialState);
  const [publishState, publishAction, publishPending] = useActionState(setMediaPublished, initialState);
  const id = String(record.id);
  return <article className="admin-media-card">
    <h3>{String(record.storage_path ?? "Uploaded image")}</h3>
    <p>{String(record.mime_type)} · {record.published ? "Published" : "Private"}</p>
    <form action={metadataAction} className="admin-record-form">
      <input type="hidden" name="id" value={id} />
      <label htmlFor={`alt-${id}`}>Alternative text</label><input id={`alt-${id}`} name="alt_text" defaultValue={String(record.alt_text ?? "")} maxLength={300} />
      <label htmlFor={`caption-${id}`}>Caption</label><input id={`caption-${id}`} name="caption" defaultValue={String(record.caption ?? "")} maxLength={500} />
      <label htmlFor={`consent-${id}`}>Publication consent record ID</label><input id={`consent-${id}`} name="consent_record_id" defaultValue={String(record.consent_record_id ?? "")} />
      <label className="checkbox-row"><input type="checkbox" name="decorative" defaultChecked={Boolean(record.decorative)} /> Decorative image</label>
      <button type="submit" className="button button-outline" disabled={metadataPending}>{metadataPending ? "Saving…" : "Save metadata"}</button>
      {metadataState.error && <p role="alert" className="form-status">{metadataState.error}</p>}
      {metadataState.success && <p role="status" className="form-status">{metadataState.success}</p>}
    </form>
    <form action={publishAction} className="admin-media-publish">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="published" value={record.published ? "false" : "true"} />
      <button type="submit" className={record.published ? "button button-outline" : "button button-primary"} disabled={publishPending}>
        {publishPending ? "Updating…" : record.published ? "Unpublish" : "Publish with consent"}
      </button>
      {publishState.error && <p role="alert" className="form-status">{publishState.error}</p>}
      {publishState.success && <p role="status" className="form-status">{publishState.success}</p>}
    </form>
  </article>;
}
