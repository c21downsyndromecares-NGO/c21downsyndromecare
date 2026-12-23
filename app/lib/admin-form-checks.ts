// Catches problems the editor can fix before anything is sent to the server.
export function localSaveProblem(moduleId: string, data: FormData, hasUnuploadedFile: boolean): string | null {
  // A chosen file is uploaded automatically on Save, so it counts as the photo.
  if (hasUnuploadedFile) return null;
  if (moduleId === "volunteer-profiles") {
    const hasAsset = String(data.get("media_asset_id") ?? "").trim() !== "";
    const hasUrl = String(data.get("image_url") ?? "").trim() !== "";
    if (!hasAsset && !hasUrl) return "Please choose a photo to upload (or click 'Upload and select') or enter a valid photo URL before saving.";
  }
  return null;
}
