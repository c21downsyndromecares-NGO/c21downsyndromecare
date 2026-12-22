import { writeFile } from "node:fs/promises";
import sharp from "sharp";

// Usage: tsx scripts/generate-favicons.ts   (npm run favicons:generate)
// Builds the text-free C21 mark favicon set from public/logo512.png (the mark only; the wordmark lives in public/c21-logo.png).
// Outputs are Next.js App Router metadata file conventions: app/icon.png, app/apple-icon.png and app/favicon.ico.

const source = "public/logo512.png";
const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
const white = { r: 255, g: 255, b: 255, alpha: 1 };

async function square(size: number, padding: number, background: typeof white | typeof transparent) {
  const inner = await sharp(source).trim().resize({ width: size - padding * 2, height: size - padding * 2, fit: "contain", background: transparent }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background } }).composite([{ input: inner, gravity: "center" }]);
}

// ICO container holding PNG payloads (supported by every current browser).
function buildIco(images: { size: number; png: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + images.length * 16;
  const entries = images.map(({ size, png }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map((image) => image.png)]);
}

async function main() {
  await writeFile("app/icon.png", await (await square(512, 32, transparent)).png({ compressionLevel: 9 }).toBuffer());
  await writeFile("app/apple-icon.png", await (await square(180, 18, white)).flatten({ background: white }).png({ compressionLevel: 9 }).toBuffer());
  const sizes = [16, 32, 48];
  const images = await Promise.all(sizes.map(async (size) => ({ size, png: await (await square(size, Math.max(1, Math.round(size * 0.06)), transparent)).png({ compressionLevel: 9 }).toBuffer() })));
  await writeFile("app/favicon.ico", buildIco(images));
  console.log("Wrote app/icon.png, app/apple-icon.png and app/favicon.ico from", source);
}

main().catch((error) => { console.error(error); process.exit(1); });
