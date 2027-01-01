import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { optimizeMedia } from "../app/lib/optimize-media.server";

test("rotates EXIF orientation, strips metadata and avoids enlarging", async () => {
  const input = await sharp({ create: { width: 80, height: 40, channels: 3, background: "#3388aa" } })
    .jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const images = await optimizeMedia(input, "image/jpeg");
  assert.equal(images.length, 1);
  assert.equal(images[0].width, 40);
  assert.equal(images[0].height, 80);
  const metadata = await sharp(images[0].bytes).metadata();
  assert.equal(metadata.format, "webp");
  assert.equal(metadata.exif, undefined);
  assert.equal(metadata.orientation, undefined);
  assert.equal(metadata.space, "srgb");
});

test("produces bounded responsive WebP widths and preserves graphic transparency", async () => {
  const photo = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#aabbcc" } }).jpeg().toBuffer();
  const variants = await optimizeMedia(photo, "image/jpeg");
  assert.deepEqual(variants.map((item) => [item.width, item.height]), [[480, 240], [960, 480], [1920, 960]]);
  const graphic = await sharp({ create: { width: 50, height: 20, channels: 4, background: { r: 100, g: 25, b: 200, alpha: 0.4 } } }).png().toBuffer();
  const [optimized] = await optimizeMedia(graphic, "image/png");
  assert.deepEqual(await sharp(optimized.bytes).raw().toBuffer(), await sharp(graphic).raw().toBuffer());
  assert.equal((await sharp(optimized.bytes).metadata()).hasAlpha, true);
});

test("rejects malformed or mislabeled inputs", async () => {
  const png = await sharp({ create: { width: 1, height: 1, channels: 3, background: "#fff" } }).png().toBuffer();
  await assert.rejects(() => optimizeMedia(png, "image/jpeg"), /format/);
  await assert.rejects(() => optimizeMedia(Buffer.from("invalid"), "image/png"));
});
