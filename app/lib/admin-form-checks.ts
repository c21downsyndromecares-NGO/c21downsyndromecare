// Catches problems the editor can fix before anything is sent to the server.
export function localSaveProblem(moduleId: string, data: FormData, hasUnuploadedFile: boolean): string | null {
  if (hasUnuploadedFile) return "Please click 'Upload and select' to finish uploading your selected photo before saving.";
  if (moduleId === "volunteer-profiles") {
    const hasAsset = String(data.get("media_asset_id") ?? "").trim() !== "";
    const hasUrl = String(data.get("image_url") ?? "").trim() !== "";
    if (!hasAsset && !hasUrl) return "Please upload a photo (and click 'Upload and select') or enter a valid photo URL before saving.";
  }
  return null;
}
