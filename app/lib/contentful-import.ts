// Pure mapping/validation for the one-off Contentful import. No network or Supabase access lives here.
import { createHash } from "node:crypto";

type Localised<T> = { [locale: string]: T } | undefined;
type Link = { sys: { id: string } };
export type ContentfulExport = {
  assets: { sys: { id: string; publishedVersion?: number }; fields: { title?: Localised<string>; description?: Localised<string>; file?: Localised<{ url: string; fileName: string; contentType: string; details?: { size?: number } }> } }[];
  entries: { sys: { id: string; contentType: { sys: { id: string } }; publishedVersion?: number }; fields: Record<string, Localised<unknown>> }[];
};

export const LOCALE = "en-US";
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const hosts = new Set(["images.ctfassets.net"]);

export const field = <T = unknown>(entry: { fields: Record<string, Localised<unknown>> }, name: string): T | undefined => entry.fields[name]?.[LOCALE] as T | undefined;
const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
export const linkId = (value: unknown): string | null => (value && typeof value === "object" && "sys" in value ? (value as Link).sys.id : null);
export const linkIds = (value: unknown): string[] => (Array.isArray(value) ? value.map(linkId).filter((id): id is string => Boolean(id)) : []);

const externalId = (kind: string, id: string) => `contentful:${kind}:${id}`;
export const assetExternalId = (id: string) => externalId("asset", id);
export const entryExternalId = (type: string, id: string) => externalId(type, id);
// Deterministic, collision-resistant slug so re-runs hit the same row.
export const slugFor = (title: string, id: string) => {
  const base = title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "imported";
  return `${base}-${createHash("sha256").update(id).digest("hex").slice(0, 8)}`;
};

export type AssetPlan = { externalId: string; contentfulId: string; url: string; storagePath: string; mimeType: string; label: string } | { skipped: string; contentfulId: string };

export function planAsset(asset: ContentfulExport["assets"][number], labels: Map<string, string>): AssetPlan {
  const contentfulId = asset.sys.id;
  const file = asset.fields.file?.[LOCALE];
  if (!file?.url) return { skipped: "no file", contentfulId };
  const url = new URL(file.url.startsWith("//") ? `https:${file.url}` : file.url);
  if (url.protocol !== "https:" || !hosts.has(url.hostname)) return { skipped: "unexpected host", contentfulId };
  const extension = extensions[file.contentType];
  if (!extension) return { skipped: `unsupported type ${file.contentType}`, contentfulId };
  if ((file.details?.size ?? 0) > MAX_IMAGE_BYTES) return { skipped: "larger than 5 MB", contentfulId };
  const label = labels.get(contentfulId) || text(asset.fields.title?.[LOCALE]) || text(asset.fields.description?.[LOCALE]) || file.fileName.replace(/\.[^.]+$/, "");
  return {
    externalId: assetExternalId(contentfulId), contentfulId, url: url.toString(), mimeType: file.contentType, label: label.slice(0, 300),
    storagePath: `contentful/${contentfulId}.${extension}`,
  };
}

export type VolunteerRow = { external_id: string; name: string; role: string; sort_order: number; consent_confirmed: false; published: false; assetId: string | null };
export type ProgramRow = { external_id: string; slug: string; title: string; summary: string; description: string; category: string; availability: string; status: "draft" | "published"; assetIds: string[] };
export type ResourceRow = { external_id: string; slug: string; title: string; summary: string; body: string; status: "draft"; assetIds: string[] };
export type StagedRow = { external_id: string; content_type: string; source_status: "published" | "draft"; payload: Record<string, unknown>; asset_ids: string[] };

export const directTypes = new Set(["volunteers", "projects", "blog"]);
export const stagedTypes = new Set(["team", "faq", "testimonial", "missionAndVisionStatements", "aimsAndObjectives", "achievement", "pageHeroes", "changeTheWorld", "successDonation", "successOfOurCompletedProjects", "aboutPageFirstDescription"]);

export type ImportPlan = {
  assets: AssetPlan[]; volunteers: VolunteerRow[]; programs: ProgramRow[]; resources: ResourceRow[]; staged: StagedRow[]; ignored: { type: string; id: string; reason: string }[];
  draftsSkipped: number;
};

export function buildPlan(data: ContentfulExport): ImportPlan {
  const plan: ImportPlan = { assets: [], volunteers: [], programs: [], resources: [], staged: [], ignored: [], draftsSkipped: 0 };
  const labels = new Map<string, string>();
  let order = 0;
  for (const entry of data.entries) {
    const type = entry.sys.contentType.sys.id;
    const id = entry.sys.id;
    const published = Boolean(entry.sys.publishedVersion);
    const assetIds = Object.values(entry.fields).flatMap((localised) => { const v = localised?.[LOCALE]; return linkId(v) ? [linkId(v) as string] : linkIds(v); });

    if (type === "volunteers") {
      const name = text(field(entry, "volunteerName"));
      const role = text(field(entry, "volunteerRole"));
      if (!name || !role) { plan.ignored.push({ type, id, reason: "missing name or role" }); continue; }
      const assetId = linkId(field(entry, "volunteerImage"));
      if (assetId) labels.set(assetId, `Portrait of ${name}`);
      // Imported people stay unpublished until an editor records documented consent.
      plan.volunteers.push({ external_id: entryExternalId(type, id), name: name.slice(0, 120), role: role.slice(0, 120), sort_order: order++, consent_confirmed: false, published: false, assetId });
    } else if (type === "projects") {
      const title = text(field(entry, "projectTitle"));
      if (!title) { plan.ignored.push({ type, id, reason: "missing title" }); continue; }
      const body = [field(entry, "projectDescription"), field(entry, "descriptTwo"), field(entry, "descriptionThree")].map(text).filter(Boolean).join("\n\n");
      linkIds(field(entry, "projectImage")).forEach((assetId) => labels.set(assetId, title));
      plan.programs.push({ external_id: entryExternalId(type, id), slug: slugFor(title, id), title: title.slice(0, 200), summary: text(field(entry, "projectDescription")).split("\n")[0].slice(0, 280) || title, description: body, category: "Imported project", availability: "closed", status: "draft", assetIds });
    } else if (type === "blog") {
      const title = text(field(entry, "blogTitle"));
      if (!title) { plan.ignored.push({ type, id, reason: "missing title" }); continue; }
      const body = text(field(entry, "blogDescription"));
      linkIds(field(entry, "blogImage")).forEach((assetId) => labels.set(assetId, title));
      plan.resources.push({ external_id: entryExternalId(type, id), slug: slugFor(title, id), title: title.slice(0, 200), summary: body.split("\n")[0].slice(0, 280), body, status: "draft", assetIds });
    } else if (stagedTypes.has(type)) {
      const payload = Object.fromEntries(Object.entries(entry.fields).map(([name, localised]) => [name, localised?.[LOCALE] ?? null]));
      plan.staged.push({ external_id: entryExternalId(type, id), content_type: type, source_status: published ? "published" : "draft", payload, asset_ids: assetIds });
    } else {
      plan.ignored.push({ type, id, reason: "no mapping" });
    }
    if (!published) plan.draftsSkipped += 1;
  }
  plan.assets = data.assets.map((asset) => planAsset(asset, labels));
  return plan;
}
