"use client";

import { useActionState, useState } from "react";
import { FormErrorBanner } from "../components/FormErrorBanner";
import { networkMessage } from "../lib/action-result";
import { CompressionPill, useImageCompression } from "./useImageCompression";
import { evaluateMediaPublication, type ConsentSummary } from "@/lib/media-service";
import {
  deleteMediaAsset, replaceMediaFile, saveMediaConsent, setMediaArchivedState, setMediaPublished, uploadMedia,
  type MediaActionState,
} from "./media-actions";
import { buttonClass } from "@/lib/button-classes";
import { checkboxRow, formCard, formStatus, formStatusError } from "@/lib/ui-classes";
import { ConsentPublish } from "./ConsentPublish";
import { adminMediaCard, adminMediaPublish, adminRecordForm } from "@/lib/admin-classes";

const initialState: MediaActionState = {};

function Status({ state }: { state: MediaActionState }) {
  return <>
    {state.error && <p role="alert" className={formStatusError}>{state.error}</p>}
    {state.success && <p role="status" className={formStatus}>{state.success}</p>}
    {state.warning && <p role="alert" className={formStatusError}>{state.warning}</p>}
  </>;
}

export function AdminMediaUpload() {
  const [state, rawAction, pending] = useActionState(uploadMedia, initialState);
  const { status, prepare } = useImageCompression("editorial");
  const [localError, setLocalError] = useState("");
  const action = async (data: FormData) => {
    setLocalError("");
    const file = data.get("file");
    if (file instanceof File) { const ready = await prepare(file); if (!ready) return; data.set("file", ready); }
    try { await rawAction(data); } catch { setLocalError(networkMessage); }
  };
  return <form action={action} className={`${formCard} ${adminRecordForm}`}>
    <h2>Upload a photo</h2>
    <p>JPEG, PNG or WebP photos only. Large photos are made smaller automatically (up to 5 MB). Photos stay private until permission to show them is confirmed and an editor publishes them.</p>
    <label htmlFor="media-file">Choose a photo</label><input id="media-file" name="file" type="file" accept="image/jpeg,image/png,image/webp" required />
    <label htmlFor="media-alt">Describe this photo for visitors who use screen readers</label><input id="media-alt" name="alt_text" maxLength={300} />
    <label htmlFor="media-caption">Caption (optional, shown under the photo)</label><input id="media-caption" name="caption" maxLength={500} />
    <label className={checkboxRow}><input type="checkbox" name="decorative" /> This photo is only decoration (no description needed)</label>
    <fieldset className="my-3 rounded-lg border border-(--line) p-3"><legend>Optional: confirm permission and show it on the website now</legend>
      <label className={checkboxRow}><input type="checkbox" name="consent_confirmed" /> We have written permission to show this photo</label>
      <label htmlFor="media-subject">Who is in the photo (or the group name)</label><input id="media-subject" name="subject_name" maxLength={120} />
      <label htmlFor="media-consent-note">Where is the permission kept? (optional note)</label><input id="media-consent-note" name="consent_note" maxLength={300} />
      <label className={checkboxRow}><input type="checkbox" name="publish_now" /> Show on the website straight away</label>
    </fieldset>
    <button className={buttonClass("primary", { extra: "mt-4" })} type="submit" disabled={pending}>{pending ? "Uploading…" : "Upload"}</button>
    {status?.error ? <FormErrorBanner error={status.text} /> : <CompressionPill status={status} />}
    <FormErrorBanner error={localError} />
    <Status state={state} />
  </form>;
}

export function AdminMediaItem({ record, consent }: { record: Record<string, unknown>; consent: ConsentSummary | null }) {
  const [metadataState, metadataAction, metadataPending] = useActionState(saveMediaConsent, initialState);
  const [publishState, publishAction, publishPending] = useActionState(setMediaPublished, initialState);
  const [replaceState, rawReplaceAction, replacePending] = useActionState(replaceMediaFile, initialState);
  const { status: replaceStatus, prepare: prepareReplace } = useImageCompression("editorial");
  const [localReplaceError, setLocalReplaceError] = useState("");
  const replaceAction = async (data: FormData) => {
    setLocalReplaceError("");
    const file = data.get("file");
    if (file instanceof File) { const ready = await prepareReplace(file); if (!ready) return; data.set("file", ready); }
    try { await rawReplaceAction(data); } catch { setLocalReplaceError(networkMessage); }
  };
  const [archiveState, archiveAction, archivePending] = useActionState(setMediaArchivedState, initialState);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteMediaAsset, initialState);
  const id = String(record.id);
  const published = Boolean(record.published);
  const archived = Boolean(record.archived_at);
  // Same rules as the server and database; shown here so editors see why publication is blocked.
  const check = evaluateMediaPublication({
    alt_text: String(record.alt_text ?? ""), decorative: Boolean(record.decorative), archived_at: archived ? String(record.archived_at) : null,
    consent_record_id: record.consent_record_id ? String(record.consent_record_id) : null,
  }, consent);
  const publishBlocked = !published && !check.ok;

  return <article className={adminMediaCard}>
    <h3>{String(record.storage_path ?? "Uploaded image")}</h3>
    <p>{String(record.mime_type)} · {archived ? "Archived" : published ? "Published" : "Private"}</p>
    <form action={metadataAction} className={adminRecordForm}>
      <input type="hidden" name="id" value={id} />
      <label htmlFor={`alt-${id}`}>Describe this photo for visitors who use screen readers</label><input id={`alt-${id}`} name="alt_text" defaultValue={String(record.alt_text ?? "")} maxLength={300} />
      <label htmlFor={`caption-${id}`}>Caption (optional, shown under the photo)</label><input id={`caption-${id}`} name="caption" defaultValue={String(record.caption ?? "")} maxLength={500} />
      <input type="hidden" name="consent_record_id" value={String(record.consent_record_id ?? "")} />
      <label className={checkboxRow}><input type="checkbox" name="decorative" defaultChecked={Boolean(record.decorative)} /> Decorative image</label>
      <button type="submit" className={buttonClass("outline")} disabled={metadataPending}>{metadataPending ? "Saving…" : "Save metadata"}</button>
      <Status state={metadataState} />
    </form>

    {!published && !archived && <ConsentPublish mediaId={id} />}
    <form action={publishAction} className={adminMediaPublish}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="published" value={published ? "false" : "true"} />
      <button type="submit" className={published ? buttonClass("outline") : buttonClass("primary")} disabled={publishPending || publishBlocked} aria-describedby={publishBlocked ? `publish-blocked-${id}` : undefined}>
        {publishPending ? "Updating…" : published ? "Unpublish" : "Publish with consent"}
      </button>
      {publishBlocked && !check.ok && <p id={`publish-blocked-${id}`} className={formStatus}>Publishing blocked: {check.reason}</p>}
      <Status state={publishState} />
    </form>

    <form action={replaceAction} className={`${adminRecordForm} ${adminMediaPublish}`}>
      <label htmlFor={`replace-${id}`}>Replace image file</label>
      <input id={`replace-${id}`} name="file" type="file" accept="image/jpeg,image/png,image/webp" required />
      <input type="hidden" name="id" value={id} />
      <p className={formStatus}>Replacing returns the image to private; consent must be re-verified before publishing. The old file is deleted from storage.</p>
      <button type="submit" className={buttonClass("outline")} disabled={replacePending}>{replacePending ? "Replacing…" : "Replace file"}</button>
      {replaceStatus?.error ? <FormErrorBanner error={replaceStatus.text} /> : <CompressionPill status={replaceStatus} />}
      <FormErrorBanner error={localReplaceError} />
      <Status state={replaceState} />
    </form>

    <form action={archiveAction} className={adminMediaPublish}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="archived" value={archived ? "false" : "true"} />
      <button type="submit" className={buttonClass("outline")} disabled={archivePending}>{archivePending ? "Updating…" : archived ? "Restore (stays private)" : "Archive"}</button>
      <Status state={archiveState} />
    </form>

    <form action={deleteAction} className={adminMediaPublish}>
      <input type="hidden" name="id" value={id} />
      <label className={checkboxRow}><input type="checkbox" name="confirm" required /> Permanently delete this unused, unpublished image</label>
      <button type="submit" className={buttonClass("outline")} disabled={deletePending || published}>{deletePending ? "Deleting…" : "Delete permanently"}</button>
      <Status state={deleteState} />
    </form>
  </article>;
}
