// One-off, idempotent Contentful -> Supabase import.
//   npx tsx scripts/import-contentful.ts <export.json>            (dry run: prints the plan only)
//   npx tsx scripts/import-contentful.ts <export.json> --apply    (needs SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET)
// Secrets are read from the environment only and are never printed.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { buildPlan, type ContentfulExport } from "../app/lib/contentful-import";

async function main() {
  const [file, ...flags] = process.argv.slice(2);
  if (!file) throw new Error("Usage: import-contentful.ts <export.json> [--apply]");
  const plan = buildPlan(JSON.parse(readFileSync(file, "utf8")) as ContentfulExport);
  const importable = plan.assets.filter((asset) => "storagePath" in asset);
  const summary = {
    assets: importable.length,
    assetsSkipped: plan.assets
      .filter((asset) => "skipped" in asset)
      .map((asset) => ({ id: asset.contentfulId, reason: (asset as { skipped: string }).skipped })),
    volunteerProfiles: plan.volunteers.length,
    programsDraft: plan.programs.length,
    resourcesDraft: plan.resources.length,
    eventsDraft: plan.events.length,
    faqsDraft: plan.faqs.length,
    stagedEntries: plan.staged.length,
    draftEntries: plan.draftsSkipped,
    ignored: plan.ignored,
  };
  if (!flags.includes("--apply")) {
    console.log("DRY RUN", JSON.stringify(summary, null, 2));
    return;
  }

  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "c21-media";
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
  const db = createClient(url, key, { auth: { persistSession: false } });

  const assetRowIds = new Map<string, string>();
  let uploaded = 0, reused = 0, failed = 0;
  for (const asset of importable) {
    if (!("storagePath" in asset)) continue;
    const existing = await db.from("media_assets").select("id").eq("external_id", asset.externalId).maybeSingle();
    if (existing.data) { assetRowIds.set(asset.contentfulId, existing.data.id); reused++; continue; }
    const response = await fetch(asset.url);
    if (!response.ok) { failed++; console.warn(`asset ${asset.contentfulId}: download failed (${response.status})`); continue; }
    const bytes = new Uint8Array(await response.arrayBuffer());
    const stored = await db.storage.from(bucket).upload(asset.storagePath, bytes, { contentType: asset.mimeType, upsert: true });
    if (stored.error) { failed++; console.warn(`asset ${asset.contentfulId}: upload failed`); continue; }
    const row = await db
      .from("media_assets")
      .upsert(
        { external_id: asset.externalId, storage_path: asset.storagePath, mime_type: asset.mimeType, alt_text: asset.label, decorative: false, published: false },
        { onConflict: "external_id" }
      )
      .select("id")
      .single();
    if (row.error) { failed++; console.warn(`asset ${asset.contentfulId}: metadata failed`); continue; }
    assetRowIds.set(asset.contentfulId, row.data.id);
    uploaded++;
  }

  const check = (label: string, error: { message: string } | null) => {
    if (error) throw new Error(`${label} upsert failed: ${error.message}`);
  };

  const volunteerRows = plan.volunteers
    .map(({ assetId, ...row }) => ({ ...row, media_asset_id: assetId ? assetRowIds.get(assetId) ?? null : null, image_url: null }))
    .filter((row) => row.media_asset_id);
  if (volunteerRows.length) {
    check("volunteer_profiles", (await db.from("volunteer_profiles").upsert(volunteerRows, { onConflict: "external_id", ignoreDuplicates: false })).error);
  }

  if (plan.programs.length) {
    const programRows = plan.programs.map(({ assetIds, ...row }) => { void assetIds; return row; });
    check("programs", (await db.from("programs").upsert(programRows, { onConflict: "external_id" })).error);
  }

  if (plan.resources.length) {
    const resourceRows = plan.resources.map(({ assetIds, ...row }) => { void assetIds; return row; });
    check("resources", (await db.from("resources").upsert(resourceRows, { onConflict: "external_id" })).error);
  }

  if (plan.events.length) {
    const eventRows = plan.events.map(({ assetIds, ...row }) => { void assetIds; return row; });
    check("events", (await db.from("events").upsert(eventRows, { onConflict: "external_id" })).error);
  }

  if (plan.staged.length) {
    check("content_import_entries", (await db.from("content_import_entries").upsert(plan.staged, { onConflict: "external_id" })).error);
  }

  console.log("APPLIED", JSON.stringify({ ...summary, assetsUploaded: uploaded, assetsReused: reused, assetsFailed: failed }, null, 2));
}

main().catch((error) => { console.error(error instanceof Error ? error.message : "Import failed."); process.exit(1); });
