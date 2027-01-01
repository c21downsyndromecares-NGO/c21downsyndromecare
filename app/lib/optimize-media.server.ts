import sharp from "sharp";

export const MAX_MEDIA_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_STORED_BYTES = 5 * 1024 * 1024;
const MAX_EDGE = 1920;
const PIXEL_LIMIT = 40_000_000;

export type OptimizedImage = {
  width: number;
  height: number;
  bytes: Buffer;
};

export async function optimizeMedia(input: Buffer, mimeType: string): Promise<OptimizedImage[]> {
  const image = sharp(input, { limitInputPixels: PIXEL_LIMIT, failOn: "warning" });
  const metadata = await image.metadata();
  const expected = { "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" }[mimeType];
  if (!expected || metadata.format !== expected || !metadata.width || !metadata.height || (metadata.pages ?? 1) !== 1) {
    throw new Error("The image format is not supported.");
  }
  const oriented = metadata.autoOrient ?? { width: metadata.width, height: metadata.height };
  const scale = Math.min(1, MAX_EDGE / Math.max(oriented.width, oriented.height));
  const maxWidth = Math.max(1, Math.round(oriented.width * scale));
  const widths = [...new Set([480, 960, maxWidth].map((width) => Math.min(width, maxWidth)))].sort((a, b) => a - b);
  const lossless = mimeType === "image/png" || Boolean(metadata.hasAlpha);
  const images: OptimizedImage[] = [];
  for (const width of widths) {
    const { data, info } = await sharp(input, { limitInputPixels: PIXEL_LIMIT, failOn: "warning" })
      .rotate()
      .toColourspace("srgb")
      .resize({ width, withoutEnlargement: true })
      .webp(lossless ? { lossless: true, effort: 4 } : { quality: 86, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    if (data.length > MAX_STORED_BYTES) throw new Error("The optimized image is still larger than 5 MB. Try a simpler or smaller image.");
    images.push({ width: info.width, height: info.height, bytes: data });
  }
  return images;
}
