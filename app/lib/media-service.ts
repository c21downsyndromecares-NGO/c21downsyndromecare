export type MediaAsset = {
  id: string;
  storage_path: string;
  mime_type: string;
  alt_text: string;
  decorative: boolean;
  published: boolean;
  consent_record_id: string | null;
  archived_at: string | null;
  derivatives?: MediaDerivative[];
};

export type MediaDerivative = { path: string; width: number; height: number; byte_size: number };

export function parseMediaDerivatives(value: unknown): MediaDerivative[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is MediaDerivative => item !== null && typeof item === "object"
    && typeof item.path === "string" && Number.isInteger(item.width) && item.width > 0
    && Number.isInteger(item.height) && item.height > 0 && Number.isInteger(item.byte_size) && item.byte_size > 0);
}

export type ConsentSummary = {
  id: string;
  consent_type: string;
  subject_type: string;
  granted: boolean;
  guardian_confirmed: boolean;
  withdrawn_at: string | null;
};

export type PublicationCheck = { ok: true } | { ok: false; reason: string };

// Mirrors the database trigger enforce_media_publication_consent; the database remains the final control.
export function evaluateMediaPublication(
  asset: Pick<MediaAsset, "alt_text" | "decorative" | "archived_at" | "consent_record_id">,
  consent: ConsentSummary | null | undefined,
): PublicationCheck {
  if (asset.archived_at) return { ok: false, reason: "Archived media cannot be published. Restore it first." };
  if (!asset.decorative && !asset.alt_text.trim()) return { ok: false, reason: "Add alternative text or mark the image decorative before publishing." };
  if (!asset.consent_record_id) return { ok: false, reason: "Link a publication consent record before publishing." };
  if (!consent || consent.id !== asset.consent_record_id) return { ok: false, reason: "The linked consent record could not be verified." };
  if (consent.consent_type !== "publication" || !["media", "child"].includes(consent.subject_type)) {
    return { ok: false, reason: "The linked record is not a media publication consent." };
  }
  if (!consent.granted || consent.withdrawn_at) return { ok: false, reason: "Publication consent is not active (not granted or withdrawn)." };
  if (consent.subject_type === "child" && !consent.guardian_confirmed) return { ok: false, reason: "Guardian confirmation is required for child-related media." };
  return { ok: true };
}

export type MediaResult = { ok: true; message: string; warning?: string } | { ok: false; error: string };

export type MediaDeps = {
  getAsset(id: string): Promise<MediaAsset | null>;
  getConsent(id: string): Promise<ConsentSummary | null>;
  countReferences(asset: MediaAsset): Promise<number>;
  updateAsset(id: string, patch: Record<string, unknown>): Promise<boolean>;
  deleteAsset(id: string): Promise<boolean>;
  uploadObject(path: string, bytes: ArrayBuffer, contentType: string): Promise<boolean>;
  removeObject(path: string): Promise<boolean>;
  audit(action: string, id: string, details: Record<string, unknown>): Promise<boolean>;
};

export type PreparedMedia = {
  path: string;
  bytes: ArrayBuffer;
  width: number;
  height: number;
  originalBytes: number;
  derivatives: (MediaDerivative & { bytes: ArrayBuffer })[];
};

export async function uploadPreparedMedia(
  deps: Pick<MediaDeps, "uploadObject" | "removeObject" | "audit"> & { insertAsset(data: Record<string, unknown>): Promise<string | null> },
  file: PreparedMedia,
  metadata: { alt_text: string; caption: string; decorative: boolean; uploaded_by: string },
): Promise<{ ok: true; id: string; warning?: string } | { ok: false; error: string }> {
  const uploaded: string[] = [];
  for (const object of [{ path: file.path, bytes: file.bytes }, ...file.derivatives]) {
    if (!(await deps.uploadObject(object.path, object.bytes, "image/webp"))) {
      const cleaned = (await Promise.all(uploaded.map((path) => deps.removeObject(path)))).every(Boolean);
      return { ok: false, error: cleaned ? "The image could not be uploaded. Check storage configuration and your content role." : "The image upload failed and uploaded files need administrator cleanup." };
    }
    uploaded.push(object.path);
  }
  const id = await deps.insertAsset({
    ...metadata, storage_path: file.path, mime_type: "image/webp", published: false,
    width: file.width, height: file.height, byte_size: file.originalBytes, optimized_byte_size: file.bytes.byteLength,
    derivatives: file.derivatives.map(({ path, width, height, byte_size }) => ({ path, width, height, byte_size })),
  });
  if (!id) {
    const cleaned = (await Promise.all(uploaded.map((path) => deps.removeObject(path)))).every(Boolean);
    return { ok: false, error: cleaned ? "Media metadata could not be saved; the uploaded files were removed." : "Media metadata could not be saved and uploaded files need administrator cleanup." };
  }
  const audited = await deps.audit("media.upload", id, { storage_path: file.path, mime_type: "image/webp" });
  return { ok: true, id, warning: audited ? undefined : "The audit entry could not be written." };
}

const orphanWarning = "The previous Storage object could not be removed and needs administrator cleanup; the failure was logged.";

export async function setMediaPublication(deps: MediaDeps, id: string, published: boolean): Promise<MediaResult> {
  const asset = await deps.getAsset(id);
  if (!asset) return { ok: false, error: "The media item was not found." };
  if (published) {
    const consent = asset.consent_record_id ? await deps.getConsent(asset.consent_record_id) : null;
    const check = evaluateMediaPublication(asset, consent);
    if (!check.ok) {
      await deps.audit("media.publish_blocked", id, { reason: check.reason });
      return { ok: false, error: check.reason };
    }
  }
  if (!(await deps.updateAsset(id, { published }))) return { ok: false, error: "Media visibility was not changed. Active publication and guardian consent are required." };
  const audited = await deps.audit(published ? "media.publish" : "media.unpublish", id, { consent_record_id: asset.consent_record_id });
  return { ok: true, message: published ? "Media published with consent verification." : "Media unpublished.", warning: audited ? undefined : "The change was saved but the audit entry could not be written." };
}

export async function saveMediaMetadata(
  deps: MediaDeps,
  id: string,
  metadata: { alt_text: string; caption: string; decorative: boolean; consent_record_id: string | null },
): Promise<MediaResult> {
  const asset = await deps.getAsset(id);
  if (!asset) return { ok: false, error: "The media item was not found." };
  if (asset.published) {
    const consent = metadata.consent_record_id ? await deps.getConsent(metadata.consent_record_id) : null;
    const check = evaluateMediaPublication({ ...asset, ...metadata }, consent);
    if (!check.ok) return { ok: false, error: `Published media must keep valid consent. ${check.reason} Unpublish it first.` };
  }
  if (!(await deps.updateAsset(id, metadata))) return { ok: false, error: "Media metadata could not be updated. Verify the consent record exists." };
  await deps.audit("media.metadata_update", id, { consent_record_id: metadata.consent_record_id });
  return { ok: true, message: "Media metadata saved. The object remains private until separately approved for publication." };
}

// The new object is uploaded first; the old one is removed only after the database points at the new one.
export async function replaceMedia(
  deps: MediaDeps,
  id: string,
  file: { bytes: ArrayBuffer; type: string; newPath: string; derivatives?: (MediaDerivative & { bytes: ArrayBuffer })[]; width?: number; height?: number; byteSize?: number },
): Promise<MediaResult> {
  const asset = await deps.getAsset(id);
  if (!asset) return { ok: false, error: "The media item was not found." };
  if (!(await deps.uploadObject(file.newPath, file.bytes, file.type))) return { ok: false, error: "The replacement image could not be uploaded." };
  const uploaded = [file.newPath];
  for (const derivative of file.derivatives ?? []) {
    if (!(await deps.uploadObject(derivative.path, derivative.bytes, file.type))) {
      const cleanup = await Promise.all(uploaded.map((path) => deps.removeObject(path)));
      return { ok: false, error: cleanup.every(Boolean) ? "The replacement image could not be uploaded; uploaded files were removed." : "The replacement image failed and uploaded files need administrator cleanup." };
    }
    uploaded.push(derivative.path);
  }
  // Consent applies to the original image, so replacements return to private until re-verified.
  const updated = await deps.updateAsset(id, {
    storage_path: file.newPath, mime_type: file.type, published: false,
    width: file.width ?? null, height: file.height ?? null, byte_size: file.byteSize ?? null,
    optimized_byte_size: file.bytes.byteLength,
    derivatives: (file.derivatives ?? []).map(({ path, width, height, byte_size }) => ({ path, width, height, byte_size })),
  });
  if (!updated) {
    const cleaned = (await Promise.all(uploaded.map((path) => deps.removeObject(path)))).every(Boolean);
    await deps.audit("media.replace_failed", id, { new_path: file.newPath, cleaned });
    return { ok: false, error: cleaned ? "The record could not be updated; the new upload was removed." : "The record could not be updated and the new upload needs administrator cleanup." };
  }
  const removed = (await Promise.all([asset.storage_path, ...(asset.derivatives ?? []).map((item) => item.path)].map((path) => deps.removeObject(path)))).every(Boolean);
  const audited = await deps.audit("media.replace", id, {
    old_path: asset.storage_path, new_path: file.newPath, old_object_removed: removed, was_published: asset.published,
  });
  const warnings = [removed ? "" : orphanWarning, audited ? "" : "The audit entry could not be written."].filter(Boolean).join(" ");
  return { ok: true, message: asset.published ? "Image replaced and returned to private. Re-verify consent before publishing." : "Image replaced.", warning: warnings || undefined };
}

export async function setMediaArchived(deps: MediaDeps, id: string, archived: boolean, actorId: string): Promise<MediaResult> {
  const asset = await deps.getAsset(id);
  if (!asset) return { ok: false, error: "The media item was not found." };
  const patch = archived
    ? { archived_at: asset.archived_at ?? new Date().toISOString(), archived_by: actorId, published: false }
    : { archived_at: null, archived_by: null };
  if (!(await deps.updateAsset(id, patch))) return { ok: false, error: archived ? "The media item was not archived." : "The media item was not restored." };
  const audited = await deps.audit(archived ? "media.archive" : "media.restore", id, { was_published: asset.published });
  return { ok: true, message: archived ? "Media archived and made private." : "Media restored as private.", warning: audited ? undefined : "The change was saved but the audit entry could not be written." };
}

export async function deleteMedia(deps: MediaDeps, id: string): Promise<MediaResult> {
  const asset = await deps.getAsset(id);
  if (!asset) return { ok: false, error: "The media item was not found." };
  if (asset.published) return { ok: false, error: "Unpublish this media before deleting it." };
  const references = await deps.countReferences(asset);
  if (references > 0) return { ok: false, error: "This media is still used by page content or settings. Remove those references first." };
  if (!(await deps.deleteAsset(id))) return { ok: false, error: "The media record could not be deleted." };
  const removed = (await Promise.all([asset.storage_path, ...(asset.derivatives ?? []).map((item) => item.path)].map((path) => deps.removeObject(path)))).every(Boolean);
  const audited = await deps.audit("media.delete", id, { storage_path: asset.storage_path, object_removed: removed });
  const warnings = [removed ? "" : orphanWarning, audited ? "" : "The audit entry could not be written."].filter(Boolean).join(" ");
  return { ok: true, message: "Media permanently deleted.", warning: warnings || undefined };
}
