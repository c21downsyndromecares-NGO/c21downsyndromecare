// Browser-side image compression so every admin upload fits the 5 MB storage limit.
// The server still re-validates type, size and file signature; this only prepares the file.
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const QUALITY_STEPS = [0.86, 0.8, 0.74, 0.68, 0.62] as const;
export const SHRINK_FACTOR = 0.8;
export const MAX_SHRINK_ROUNDS = 4;
const MAX_INPUT_BYTES = 150 * 1024 * 1024;
const startEdge = { portrait: 1024, editorial: 1920 } as const;

export type CompressionKind = keyof typeof startEdge;
export type OutputMime = "image/webp" | "image/jpeg";
export type CompressionProgress = { percent: number; quality: number; maxEdge: number; message: string };
export type CompressionOptions = { kind: CompressionKind; mimeType?: OutputMime; onProgress?: (progress: CompressionProgress) => void };
export type CompressionResult = { file: File; originalSize: number; finalSize: number; mimeType: string; quality: number | null; maxEdge: number | null; changed: boolean };

export class ImageCompressionError extends Error {}

export type Bitmap = { width: number; height: number; close?: () => void };
export type CompressionDeps = {
  decode: (file: File) => Promise<Bitmap>;
  encode: (bitmap: Bitmap, width: number, height: number, mimeType: OutputMime, quality: number) => Promise<Blob | null>;
};

export const browserDeps: CompressionDeps = {
  // 'from-image' applies EXIF rotation so portraits are not saved sideways.
  decode: (file) => createImageBitmap(file, { imageOrientation: "from-image" }),
  async encode(bitmap, width, height, mimeType, quality) {
    const source = bitmap as ImageBitmap;
    if (typeof OffscreenCanvas !== "undefined") {
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.drawImage(source, 0, 0, width, height);
      return canvas.convertToBlob({ type: mimeType, quality });
    }
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(source, 0, 0, width, height);
    return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, quality));
  },
};

const mb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
const label = (mimeType: string) => (mimeType === "image/webp" ? "WebP" : mimeType === "image/jpeg" ? "JPEG" : "PNG");
const renamed = (name: string, mimeType: string) => `${name.replace(/\.[^.]+$/, "") || "image"}.${mimeType === "image/jpeg" ? "jpg" : "webp"}`;

export function formatCompressionSummary(result: CompressionResult): string {
  return result.changed ? `${mb(result.originalSize)} → ${mb(result.finalSize)} (${label(result.mimeType)})` : `${mb(result.originalSize)} (${label(result.mimeType)}, no change needed)`;
}

export async function compressForUpload(file: File, options: CompressionOptions, deps: CompressionDeps = browserDeps): Promise<CompressionResult> {
  const unchanged = (): CompressionResult => ({ file, originalSize: file.size, finalSize: file.size, mimeType: file.type, quality: null, maxEdge: null, changed: false });
  if (!file.type.startsWith("image/")) throw new ImageCompressionError("Choose an image file (JPEG, PNG or WebP).");
  if (file.size === 0) throw new ImageCompressionError("This file is empty. Choose a different image.");
  if (file.size <= MAX_UPLOAD_BYTES && file.type === "image/webp") return unchanged();
  if (file.size > MAX_INPUT_BYTES) throw new ImageCompressionError("This image is too large to prepare on this device. Crop it or export a smaller copy (under 150 MB) and try again.");

  let bitmap: Bitmap;
  try { bitmap = await deps.decode(file); }
  catch { throw new ImageCompressionError("We couldn’t read this image. It may be damaged or in an unsupported format — try exporting it as JPEG, PNG or WebP."); }

  try {
    let format: OutputMime = options.mimeType ?? "image/webp";
    const longest = Math.max(bitmap.width, bitmap.height);
    if (!(longest > 0)) throw new ImageCompressionError("We couldn’t read this image’s size. Try a different file.");
    const total = (MAX_SHRINK_ROUNDS + 1) * QUALITY_STEPS.length;
    let attempt = 0;
    for (let round = 0; round <= MAX_SHRINK_ROUNDS; round++) {
      const maxEdge = Math.round(startEdge[options.kind] * SHRINK_FACTOR ** round);
      const scale = Math.min(1, maxEdge / longest);
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      for (const quality of QUALITY_STEPS) {
        attempt += 1;
        options.onProgress?.({ percent: Math.round((attempt / total) * 100), quality, maxEdge, message: `Compressing (${Math.round(quality * 100)}% quality)…` });
        let blob = await deps.encode(bitmap, width, height, format, quality);
        // Some browsers silently ignore WebP; fall back to JPEG once.
        if ((!blob || blob.type !== format) && format === "image/webp") {
          format = "image/jpeg";
          blob = await deps.encode(bitmap, width, height, format, quality);
        }
        if (!blob || blob.type !== format) throw new ImageCompressionError("This browser couldn’t compress the image. Try a different browser or a smaller image.");
        if (blob.size <= MAX_UPLOAD_BYTES) {
          // Keep a small original rather than re-encoding it into something bigger.
          if (file.size <= MAX_UPLOAD_BYTES && blob.size >= file.size) return unchanged();
          return { file: new File([blob], renamed(file.name, format), { type: format, lastModified: Date.now() }), originalSize: file.size, finalSize: blob.size, mimeType: format, quality, maxEdge, changed: true };
        }
      }
    }
    throw new ImageCompressionError("This image is still larger than 5 MB after compression. Try a smaller or simpler image.");
  } catch (error) {
    if (error instanceof ImageCompressionError) throw error;
    throw new ImageCompressionError("Something went wrong while compressing the image. Please try again or choose a different file.");
  } finally {
    bitmap.close?.();
  }
}
