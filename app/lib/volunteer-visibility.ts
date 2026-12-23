type Row = Record<string, unknown>;

// Volunteers marked "show publicly" whose uploaded portrait is still unpublished in Media & Consent; the public carousel skips them.
export function volunteersHiddenByPortrait(rows: Row[], publishedAssetIds: ReadonlySet<string>): string[] {
  return rows
    .filter((row) => row.published === true && typeof row.media_asset_id === "string" && row.media_asset_id && !row.image_url && !publishedAssetIds.has(row.media_asset_id))
    .map((row) => String(row.name ?? "Unnamed volunteer"));
}
