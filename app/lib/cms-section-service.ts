import { extractMediaIds, findSlot, validateSectionContent, type SectionType } from "./cms-sections";
import { evaluateMediaPublication, type ConsentSummary, type MediaAsset } from "./media-service";

export type SectionRow = { id: string; route: string; section_key: string; section_type: SectionType; position: number; content: unknown };
export type SnapshotRow = { id: string; section_id: string; content: unknown; position: number };
export type SectionResult = { ok: true; message: string; warning?: string } | { ok: false; error: string };

export type SectionDeps = {
  getSection(id: string): Promise<SectionRow | null>;
  listRouteSections(route: string): Promise<SectionRow[]>;
  upsertDraft(row: { route: string; section_key: string; section_type: SectionType; position: number; content: unknown }): Promise<string | null>;
  updatePosition(id: string, position: number): Promise<boolean>;
  getAsset(id: string): Promise<MediaAsset | null>;
  getConsent(id: string): Promise<ConsentSummary | null>;
  publishRpc(id: string): Promise<boolean>;
  unpublishRpc(id: string): Promise<boolean>;
  getSnapshot(id: string): Promise<SnapshotRow | null>;
  rollbackRpc(snapshotId: string): Promise<boolean>;
  restoreRpc(snapshotId: string, publish: boolean): Promise<boolean>;
  audit(action: string, id: string | null, details: Record<string, unknown>): Promise<boolean>;
};

const auditWarning = "The change was saved but the audit entry could not be written.";

// Returns the first media problem for the content, or null when every referenced image is publishable.
export async function checkSectionMedia(deps: Pick<SectionDeps, "getAsset" | "getConsent">, content: unknown): Promise<string | null> {
  for (const id of extractMediaIds(content)) {
    const asset = await deps.getAsset(id);
    if (!asset) return "A referenced image no longer exists. Choose another image.";
    if (!asset.published) return "A referenced image is not published. Verify consent and publish it in the media library first.";
    const consent = asset.consent_record_id ? await deps.getConsent(asset.consent_record_id) : null;
    const check = evaluateMediaPublication(asset, consent);
    if (!check.ok) return check.reason;
  }
  return null;
}

export async function saveSectionDraft(
  deps: SectionDeps,
  input: { route: string; key: string; content: unknown; position?: number },
): Promise<SectionResult> {
  const slot = findSlot(input.route, input.key);
  if (!slot) return { ok: false, error: "That section is not part of the site registry." };
  const validated = validateSectionContent(slot.type, input.content);
  if (!validated.ok) return { ok: false, error: validated.error };
  for (const id of extractMediaIds(validated.content)) {
    const asset = await deps.getAsset(id);
    if (!asset || asset.archived_at) return { ok: false, error: "Choose an existing, unarchived image." };
  }
  const existing = (await deps.listRouteSections(slot.route)).find((row) => row.section_key === slot.key);
  const position = input.position ?? existing?.position ?? 0;
  const id = await deps.upsertDraft({ route: slot.route, section_key: slot.key, section_type: slot.type, position, content: validated.content });
  if (!id) return { ok: false, error: "The draft could not be saved." };
  const audited = await deps.audit("section.save_draft", id, { route: slot.route, section_key: slot.key });
  return { ok: true, message: "Draft saved. It is not public until published.", warning: audited ? undefined : auditWarning };
}

export async function publishSection(deps: SectionDeps, id: string): Promise<SectionResult> {
  const section = await deps.getSection(id);
  if (!section) return { ok: false, error: "The section draft was not found." };
  const validated = validateSectionContent(section.section_type, section.content);
  if (!validated.ok) return { ok: false, error: `The draft is invalid (${validated.error}).` };
  const mediaProblem = await checkSectionMedia(deps, validated.content);
  if (mediaProblem) {
    await deps.audit("section.publish_blocked", id, { route: section.route, section_key: section.section_key, reason: mediaProblem });
    return { ok: false, error: mediaProblem };
  }
  // The database function repeats the consent check and writes the snapshot and audit entry atomically.
  if (!(await deps.publishRpc(id))) return { ok: false, error: "The section was not published. Active publication consent is required for every image." };
  return { ok: true, message: "Section published and snapshot recorded." };
}

export async function unpublishSection(deps: SectionDeps, id: string): Promise<SectionResult> {
  if (!(await deps.getSection(id))) return { ok: false, error: "The section draft was not found." };
  if (!(await deps.unpublishRpc(id))) return { ok: false, error: "The section could not be unpublished." };
  return { ok: true, message: "Section unpublished. The built-in content is shown instead." };
}

export async function reorderSections(deps: SectionDeps, route: string, orderedKeys: string[]): Promise<SectionResult> {
  const rows = await deps.listRouteSections(route);
  const byKey = new Map(rows.map((row) => [row.section_key, row]));
  const unique = new Set(orderedKeys);
  if (unique.size !== orderedKeys.length || orderedKeys.some((key) => !findSlot(route, key) || !byKey.has(key))) {
    return { ok: false, error: "Save a draft for each section before reordering, and do not repeat sections." };
  }
  for (const [index, key] of orderedKeys.entries()) {
    if (!(await deps.updatePosition(byKey.get(key)!.id, index))) return { ok: false, error: "The order could not be saved." };
  }
  const audited = await deps.audit("section.reorder", byKey.get(orderedKeys[0])?.id ?? null, { route, order: orderedKeys });
  return { ok: true, message: "Section order saved as draft.", warning: audited ? undefined : auditWarning };
}

export async function rollbackSection(deps: SectionDeps, snapshotId: string): Promise<SectionResult> {
  const snapshot = await deps.getSnapshot(snapshotId);
  if (!snapshot) return { ok: false, error: "The snapshot was not found." };
  const section = await deps.getSection(snapshot.section_id);
  if (!section) return { ok: false, error: "The section was not found." };
  const validated = validateSectionContent(section.section_type, snapshot.content);
  if (!validated.ok) return { ok: false, error: "The snapshot no longer matches the current section schema." };
  if (!(await deps.rollbackRpc(snapshotId))) return { ok: false, error: "The snapshot could not be restored." };
  return { ok: true, message: "Snapshot restored as a draft. Publish again to make it public; consent is re-verified." };
}

// Restores a snapshot into the draft, optionally publishing it. Publishing re-checks consent here and again in the
// database; restore_cms_section runs both steps in one transaction, so a blocked publish leaves the draft untouched.
export async function restoreSection(deps: SectionDeps, snapshotId: string, publish: boolean): Promise<SectionResult> {
  const snapshot = await deps.getSnapshot(snapshotId);
  if (!snapshot) return { ok: false, error: "The snapshot was not found." };
  const section = await deps.getSection(snapshot.section_id);
  if (!section) return { ok: false, error: "The section was not found." };
  const validated = validateSectionContent(section.section_type, snapshot.content);
  if (!validated.ok) return { ok: false, error: "The snapshot no longer matches the current section schema." };
  if (publish) {
    const mediaProblem = await checkSectionMedia(deps, validated.content);
    if (mediaProblem) {
      await deps.audit("section.restore_blocked", section.id, { route: section.route, section_key: section.section_key, snapshot_id: snapshotId, reason: mediaProblem });
      return { ok: false, error: mediaProblem };
    }
  }
  if (!(await deps.restoreRpc(snapshotId, publish))) {
    return { ok: false, error: publish ? "The snapshot was not restored or published. Active publication consent is required for every image." : "The snapshot could not be restored." };
  }
  return { ok: true, message: publish ? "Snapshot restored and published. Consent was re-verified." : "Snapshot restored as a draft. Publish it to make it public; consent is re-verified." };
}
