"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { mediaManageRoles, roleCanAccess } from "@/lib/admin-cms";
import { isAllowedImage } from "@/lib/admin-media";
import { getAdminSession } from "@/lib/admin-auth";
import { applyMediaConsent } from "@/lib/media-consent.server";
import {
  deleteMedia, replaceMedia, saveMediaMetadata, setMediaArchived, setMediaPublication,
  type MediaAsset, type MediaDeps, type MediaResult,
} from "@/lib/media-service";

export type MediaActionState = { error?: string; success?: string; warning?: string; id?: string; label?: string };

const bucket = "c21-media";
const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const assetColumns = "id,storage_path,mime_type,alt_text,decorative,published,consent_record_id,archived_at";

type Session = NonNullable<Awaited<ReturnType<typeof getAdminSession>>>;

async function mediaSession(): Promise<Session | null> {
  const session = await getAdminSession();
  return session && roleCanAccess(session.role, mediaManageRoles) ? session : null;
}

function createDeps(session: Session): MediaDeps {
  const { supabase } = session;
  return {
    async getAsset(id) {
      const { data } = await supabase.from("media_assets").select(assetColumns).eq("id", id).maybeSingle();
      return (data as MediaAsset | null) ?? null;
    },
    async getConsent(id) {
      const { data } = await supabase.from("consent_records")
        .select("id,consent_type,subject_type,granted,guardian_confirmed,withdrawn_at").eq("id", id).maybeSingle();
      return data ?? null;
    },
    async countReferences(asset) {
      const { count, error } = await supabase.from("cms_sections").select("id", { count: "exact", head: true }).eq("media_asset_id", asset.id);
      if (error) return Number.POSITIVE_INFINITY;
      const { data: settings, error: settingsError } = await supabase.from("site_settings").select("value");
      if (settingsError) return Number.POSITIVE_INFINITY;
      const inSettings = (settings ?? []).filter((row) => {
        const serialised = JSON.stringify(row.value);
        return serialised.includes(asset.id) || serialised.includes(asset.storage_path);
      }).length;
      return (count ?? 0) + inSettings;
    },
    async updateAsset(id, patch) {
      const { data, error } = await supabase.from("media_assets").update(patch).eq("id", id).select("id");
      return !error && (data?.length ?? 0) === 1;
    },
    async deleteAsset(id) {
      const { data, error } = await supabase.from("media_assets").delete().eq("id", id).select("id");
      return !error && (data?.length ?? 0) === 1;
    },
    async uploadObject(path, bytes, contentType) {
      const { error } = await supabase.storage.from(bucket).upload(path, bytes, { contentType, upsert: false });
      return !error;
    },
    async removeObject(path) {
      const { error } = await supabase.storage.from(bucket).remove([path]);
      return !error;
    },
    async audit(action, id, details) {
      const { error } = await supabase.rpc("record_admin_audit", { p_action: action, p_table_name: "media_assets", p_record_id: id, p_details: details as never });
      return !error;
    },
  };
}

function toState(result: MediaResult): MediaActionState {
  revalidatePath("/admin/media");
  revalidatePath("/");
  revalidatePath("/about");
  revalidatePath("/admin/volunteer-profiles");
  return result.ok ? { success: result.message, warning: result.warning } : { error: result.error };
}

const denied: MediaActionState = { error: "Your role cannot manage media." };

export async function uploadMedia(_previous: MediaActionState, formData: FormData): Promise<MediaActionState> {
  const session = await mediaSession();
  if (!session) return { error: "An authorised content editor must sign in to upload media." };
  const file = formData.get("file");
  const altText = String(formData.get("alt_text") ?? "").trim();
  const caption = String(formData.get("caption") ?? "").trim();
  const decorative = formData.get("decorative") === "on";
  if (!(file instanceof File)) return { error: "Choose an image no larger than 5 MB." };
  const extension = extensions[file.type];
  if (!extension) return { error: "Only JPEG, PNG and WebP images are accepted." };
  const signature = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!isAllowedImage(file.type, file.size, signature)) return { error: "The image type or file signature is not supported, or the file exceeds 5 MB." };
  if (!decorative && altText.length < 1) return { error: "Add meaningful alt text or mark the image decorative." };
  if (altText.length > 300 || caption.length > 500) return { error: "Alt text or caption is too long." };
  const storagePath = `${session.user.id}/${randomUUID()}.${extension}`;
  const deps = createDeps(session);
  if (!(await deps.uploadObject(storagePath, await file.arrayBuffer(), file.type))) return { error: "The image could not be uploaded. Check storage configuration and your content role." };
  const { data, error: metadataError } = await session.supabase.from("media_assets").insert({
    storage_path: storagePath, mime_type: file.type, alt_text: decorative ? "" : altText, caption, decorative,
    uploaded_by: session.user.id, published: false,
  }).select("id").single();
  if (metadataError || !data) {
    const cleaned = await deps.removeObject(storagePath);
    return { error: cleaned ? "Media metadata could not be saved; the uploaded file was removed." : "Media metadata could not be saved and the uploaded file needs administrator cleanup." };
  }
  await deps.audit("media.upload", data.id, { storage_path: storagePath, mime_type: file.type });
  revalidatePath("/admin/media");
  const label = decorative ? caption || file.name : altText;
  if (formData.get("consent_confirmed") !== "on") return { success: "Image uploaded privately. Add consent metadata before publication.", id: data.id, label };
  // Optional one-step path: record consent (and publish) right after the upload.
  const publish = formData.get("publish_now") === "on";
  const consent = await applyMediaConsent(session, {
    mediaId: data.id, subjectName: String(formData.get("subject_name") ?? ""), purpose: String(formData.get("consent_note") ?? ""), publish,
  });
  revalidateMediaPaths();
  if (!consent.ok) return { success: "Image uploaded privately.", warning: `${consent.error} The image stays private.`, id: data.id, label };
  return { success: publish ? "Image uploaded, consent recorded and published." : "Image uploaded and consent recorded; it stays private until you publish it.", id: data.id, label };
}

function revalidateMediaPaths() {
  for (const path of ["/admin/media", "/admin/sections", "/admin/volunteer-profiles", "/", "/about"]) revalidatePath(path);
}

// One step: records the consent (name, purpose, admin and time) and publishes or keeps private. Volunteer banners pass volunteer_id instead of typing a name.
export async function grantMediaConsent(_previous: MediaActionState, formData: FormData): Promise<MediaActionState> {
  const session = await mediaSession();
  if (!session) return denied;
  const id = String(formData.get("id") ?? "");
  const volunteerId = String(formData.get("volunteer_id") ?? "");
  let subjectName = String(formData.get("subject_name") ?? "");
  if (volunteerId) {
    if (!z.uuid().safeParse(volunteerId).success) return { error: "Select a valid volunteer." };
    const { data: volunteer } = await session.supabase.from("volunteer_profiles").select("name,consent_confirmed,media_asset_id").eq("id", volunteerId).maybeSingle();
    if (!volunteer || volunteer.media_asset_id !== id || !volunteer.consent_confirmed) {
      return { error: "Confirm documented consent on the volunteer record first, then publish the portrait." };
    }
    subjectName = volunteer.name;
  } else if (formData.get("confirm") !== "on") {
    return { error: "Tick the box to confirm that documented consent is on file." };
  }
  const result = await applyMediaConsent(session, {
    mediaId: id, subjectName, purpose: String(formData.get("consent_note") ?? ""), publish: formData.get("publish") !== "false",
  });
  revalidateMediaPaths();
  if (!result.ok) return { error: result.error };
  return { success: formData.get("publish") === "false" ? "Consent recorded. The image stays private." : "Consent recorded and the image is published." };
}

export async function saveMediaConsent(_previous: MediaActionState, formData: FormData): Promise<MediaActionState> {
  const session = await mediaSession();
  if (!session) return denied;
  const id = String(formData.get("id") ?? "");
  const consentId = String(formData.get("consent_record_id") ?? "").trim();
  const altText = String(formData.get("alt_text") ?? "").trim();
  const caption = String(formData.get("caption") ?? "").trim();
  const decorative = formData.get("decorative") === "on";
  if (!z.uuid().safeParse(id).success || (consentId && !z.uuid().safeParse(consentId).success)
    || (!decorative && !altText) || altText.length > 300 || caption.length > 500) {
    return { error: "Provide valid media metadata and meaningful alt text." };
  }
  return toState(await saveMediaMetadata(createDeps(session), id, {
    alt_text: decorative ? "" : altText, caption, decorative, consent_record_id: consentId || null,
  }));
}

export async function setMediaPublished(_previous: MediaActionState, formData: FormData): Promise<MediaActionState> {
  const session = await mediaSession();
  const id = String(formData.get("id") ?? "");
  if (!session) return denied;
  if (!z.uuid().safeParse(id).success) return { error: "Select a valid media item." };
  return toState(await setMediaPublication(createDeps(session), id, formData.get("published") === "true"));
}

export async function replaceMediaFile(_previous: MediaActionState, formData: FormData): Promise<MediaActionState> {
  const session = await mediaSession();
  const id = String(formData.get("id") ?? "");
  const file = formData.get("file");
  if (!session) return denied;
  if (!z.uuid().safeParse(id).success || !(file instanceof File)) return { error: "Choose a replacement image no larger than 5 MB." };
  const extension = extensions[file.type];
  const signature = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!extension || !isAllowedImage(file.type, file.size, signature)) return { error: "Use a JPEG, PNG or WebP image no larger than 5 MB with a valid file signature." };
  return toState(await replaceMedia(createDeps(session), id, {
    bytes: await file.arrayBuffer(), type: file.type, newPath: `${session.user.id}/${randomUUID()}.${extension}`,
  }));
}

export async function setMediaArchivedState(_previous: MediaActionState, formData: FormData): Promise<MediaActionState> {
  const session = await mediaSession();
  const id = String(formData.get("id") ?? "");
  if (!session) return denied;
  if (!z.uuid().safeParse(id).success) return { error: "Select a valid media item." };
  return toState(await setMediaArchived(createDeps(session), id, formData.get("archived") === "true", session.user.id));
}

export async function deleteMediaAsset(_previous: MediaActionState, formData: FormData): Promise<MediaActionState> {
  const session = await mediaSession();
  const id = String(formData.get("id") ?? "");
  if (!session) return denied;
  if (!z.uuid().safeParse(id).success) return { error: "Select a valid media item." };
  if (formData.get("confirm") !== "on") return { error: "Confirm that you want to permanently delete this media." };
  return toState(await deleteMedia(createDeps(session), id));
}
