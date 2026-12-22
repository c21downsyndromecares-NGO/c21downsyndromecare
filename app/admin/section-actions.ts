"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { mediaManageRoles, roleCanAccess } from "@/lib/admin-cms";
import {
  publishSection, reorderSections, restoreSection, rollbackSection, saveSectionDraft, unpublishSection,
  type SectionDeps, type SectionResult, type SectionRow, type SnapshotRow,
} from "@/lib/cms-section-service";
import type { ConsentSummary, MediaAsset } from "@/lib/media-service";

export type SectionActionState = { error?: string; success?: string; warning?: string };

const assetColumns = "id,storage_path,mime_type,alt_text,decorative,published,consent_record_id,archived_at";
type Session = NonNullable<Awaited<ReturnType<typeof getAdminSession>>>;

async function contentSession(): Promise<Session | null> {
  const session = await getAdminSession();
  return session && roleCanAccess(session.role, mediaManageRoles) ? session : null;
}

function createDeps(session: Session): SectionDeps {
  const { supabase } = session;
  const sectionColumns = "id,route,section_key,section_type,position,content";
  return {
    async getSection(id) {
      const { data } = await supabase.from("cms_site_sections").select(sectionColumns).eq("id", id).maybeSingle();
      return (data as SectionRow | null) ?? null;
    },
    async listRouteSections(route) {
      const { data } = await supabase.from("cms_site_sections").select(sectionColumns).eq("route", route).order("position");
      return (data as SectionRow[] | null) ?? [];
    },
    async upsertDraft(row) {
      const { data, error } = await supabase.from("cms_site_sections")
        .upsert({ ...row, content: row.content as never, updated_by: session.user.id }, { onConflict: "route,section_key" }).select("id").single();
      return error || !data ? null : data.id;
    },
    async updatePosition(id, position) {
      const { data, error } = await supabase.from("cms_site_sections").update({ position, updated_by: session.user.id }).eq("id", id).select("id");
      return !error && (data?.length ?? 0) === 1;
    },
    async getAsset(id) {
      const { data } = await supabase.from("media_assets").select(assetColumns).eq("id", id).maybeSingle();
      return (data as MediaAsset | null) ?? null;
    },
    async getConsent(id) {
      const { data } = await supabase.from("consent_records")
        .select("id,consent_type,subject_type,granted,guardian_confirmed,withdrawn_at").eq("id", id).maybeSingle();
      return (data as ConsentSummary | null) ?? null;
    },
    async publishRpc(id) { return !(await supabase.rpc("publish_cms_section", { p_section_id: id })).error; },
    async unpublishRpc(id) { return !(await supabase.rpc("unpublish_cms_section", { p_section_id: id })).error; },
    async getSnapshot(id) {
      const { data } = await supabase.from("cms_section_snapshots").select("id,section_id,content,position").eq("id", id).maybeSingle();
      return (data as SnapshotRow | null) ?? null;
    },
    async rollbackRpc(id) { return !(await supabase.rpc("rollback_cms_section", { p_snapshot_id: id })).error; },
    async restoreRpc(id, publish) { return !(await supabase.rpc("restore_cms_section", { p_snapshot_id: id, p_publish: publish })).error; },
    async audit(action, id, details) {
      if (!id) return false; // record_admin_audit requires a record id.
      return !(await supabase.rpc("record_admin_audit", { p_action: action, p_table_name: "cms_site_sections", p_record_id: id, p_details: details as never })).error;
    },
  };
}

function toState(result: SectionResult): SectionActionState {
  revalidatePath("/admin/sections");
  revalidatePath("/");
  return result.ok ? { success: result.message, warning: result.warning } : { error: result.error };
}

const denied: SectionActionState = { error: "Only owners, administrators and editors can change site sections." };

export async function saveSection(_previous: SectionActionState, formData: FormData): Promise<SectionActionState> {
  const session = await contentSession();
  if (!session) return denied;
  let content: unknown;
  try { content = JSON.parse(String(formData.get("content") ?? "")); } catch { return { error: "The section content is not valid." }; }
  return toState(await saveSectionDraft(createDeps(session), {
    route: String(formData.get("route") ?? ""), key: String(formData.get("key") ?? ""), content,
  }));
}

export async function publishSectionAction(_previous: SectionActionState, formData: FormData): Promise<SectionActionState> {
  const session = await contentSession();
  const id = String(formData.get("id") ?? "");
  if (!session) return denied;
  if (!z.uuid().safeParse(id).success) return { error: "Save a draft before publishing." };
  const publish = formData.get("publish") !== "false";
  const deps = createDeps(session);
  return toState(publish ? await publishSection(deps, id) : await unpublishSection(deps, id));
}

export async function rollbackSectionAction(_previous: SectionActionState, formData: FormData): Promise<SectionActionState> {
  const session = await contentSession();
  const snapshotId = String(formData.get("snapshot_id") ?? "");
  if (!session) return denied;
  if (!z.uuid().safeParse(snapshotId).success) return { error: "Choose a snapshot." };
  return toState(await rollbackSection(createDeps(session), snapshotId));
}

export async function reorderSectionsAction(_previous: SectionActionState, formData: FormData): Promise<SectionActionState> {
  const session = await contentSession();
  if (!session) return denied;
  const route = String(formData.get("route") ?? "");
  const order = String(formData.get("order") ?? "").split(",").filter(Boolean);
  return toState(await reorderSections(createDeps(session), route, order));
}

export async function restoreSectionAction(_previous: SectionActionState, formData: FormData): Promise<SectionActionState> {
  const session = await contentSession();
  const snapshotId = String(formData.get("snapshot_id") ?? "");
  if (!session) return denied;
  if (!z.uuid().safeParse(snapshotId).success) return { error: "Choose a snapshot." };
  return toState(await restoreSection(createDeps(session), snapshotId, formData.get("publish") === "true"));
}
