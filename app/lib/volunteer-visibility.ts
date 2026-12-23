type Row = Record<string, unknown>;

// Volunteers marked "show publicly" whose uploaded portrait is still unpublished in Media & Consent; the public carousel skips them.
export function volunteersHiddenByPortrait(rows: Row[], publishedAssetIds: ReadonlySet<string>): string[] {
  return rows
    .filter((row) => row.published === true && typeof row.media_asset_id === "string" && row.media_asset_id && !row.image_url && !publishedAssetIds.has(row.media_asset_id))
    .map((row) => String(row.name ?? "Unnamed volunteer"));
}

export type HiddenPortrait = { id: string; name: string; mediaAssetId: string };

// Same rule as above, but keeps the media id so Admin can offer a one-click consent-and-publish action.
export function hiddenVolunteerPortraits(rows: Row[], publishedAssetIds: ReadonlySet<string>): HiddenPortrait[] {
  return rows
    .filter((row) => row.published === true && typeof row.media_asset_id === "string" && row.media_asset_id && !row.image_url && !publishedAssetIds.has(row.media_asset_id))
    .map((row) => ({ id: String(row.id ?? ""), name: String(row.name ?? "Unnamed volunteer"), mediaAssetId: String(row.media_asset_id) }));
}
