import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compressForUpload, formatCompressionSummary, ImageCompressionError, MAX_UPLOAD_BYTES, type CompressionDeps } from "../app/lib/image-compression";

const file = (size: number, type: string, name = "photo.jpg") => new File([new Uint8Array(size)], name, { type });
const blob = (size: number, type: string) => new Blob([new Uint8Array(size)], { type });

function deps(sizeFor: (w: number, h: number, q: number) => number, over: Partial<CompressionDeps> = {}) {
  const calls: { w: number; h: number; q: number; mime: string }[] = [];
  const d: CompressionDeps = {
    decode: async () => ({ width: 4000, height: 3000 }),
    encode: async (_b, w, h, mime, q) => { calls.push({ w, h, q, mime }); return blob(sizeFor(w, h, q), mime); },
    ...over,
  };
  return { d, calls };
}

describe("compressForUpload", () => {
  it("returns a WebP within 5 MB untouched without decoding", async () => {
    const f = file(1000, "image/webp", "a.webp");
    const { d, calls } = deps(() => 1, { decode: async () => { throw new Error("no decode"); } });
    const r = await compressForUpload(f, { kind: "editorial" }, d);
    assert.equal(r.file, f); assert.equal(r.changed, false); assert.equal(calls.length, 0);
  });

  it("compresses a large image under 5 MB, stepping quality then dimensions", async () => {
    const seen: string[] = [];
    const { d, calls } = deps((w, _h, q) => (w > 1000 ? 9_000_000 : 3_000_000 * q), {});
    const r = await compressForUpload(file(14_000_000, "image/jpeg"), { kind: "editorial", onProgress: (p) => seen.push(p.message) }, d);
    assert.ok(r.finalSize <= MAX_UPLOAD_BYTES);
    assert.equal(r.file.type, "image/webp"); assert.equal(r.file.name, "photo.webp");
    assert.equal(calls[0].w, 1920); assert.equal(calls[0].q, 0.86);
    assert.equal(calls[1].q, 0.8);
    assert.equal(Math.max(...calls.map((c) => c.w)), 1920);
    assert.equal(seen[0], "Compressing (86% quality)…");
    assert.match(formatCompressionSummary(r), /^13\.4 MB → .* MB \(WebP\)$/);
  });

  it("starts portraits at 1024px and shrinks by 0.8 per round", async () => {
    const { d, calls } = deps((w) => (w > 700 ? 9_000_000 : 1000));
    await compressForUpload(file(6_000_000, "image/png", "p.png"), { kind: "portrait" }, d);
    assert.equal(calls[0].w, 1024);
    assert.ok(calls.some((c) => c.w === 819));
    assert.ok(calls.at(-1)!.w <= 700);
  });

  it("decodes with EXIF orientation and keeps oriented dimensions", async () => {
    let decodeSawFile: File | null = null;
    const { d, calls } = deps(() => 1000, { decode: async (f) => { decodeSawFile = f; return { width: 3000, height: 4000 }; } });
    await compressForUpload(file(6_000_000, "image/jpeg"), { kind: "portrait" }, d);
    assert.notEqual(decodeSawFile, null);
    assert.equal(calls[0].w, 768); assert.equal(calls[0].h, 1024);
  });

  it("uses createImageBitmap with imageOrientation from-image in the browser decoder", async () => {
    const original = globalThis.createImageBitmap;
    let opts: unknown;
    globalThis.createImageBitmap = (async (_f: unknown, o: unknown) => { opts = o; return { width: 1, height: 1 }; }) as never;
    try {
      const { browserDeps } = await import("../app/lib/image-compression");
      await browserDeps.decode(file(10, "image/jpeg"));
      assert.deepEqual(opts, { imageOrientation: "from-image" });
    } finally { globalThis.createImageBitmap = original; }
  });

  it("falls back to JPEG when WebP encoding is unsupported", async () => {
    const { d } = deps(() => 1000, { encode: async (_b, _w, _h, mime) => blob(1000, mime === "image/webp" ? "image/png" : mime) });
    const r = await compressForUpload(file(6_000_000, "image/png", "x.png"), { kind: "editorial" }, d);
    assert.equal(r.mimeType, "image/jpeg"); assert.equal(r.file.name, "x.jpg");
  });

  it("gives friendly errors for unreadable, non-image, empty and impossible files", async () => {
    const bad = deps(() => 1, { decode: async () => { throw new Error("boom"); } });
    await assert.rejects(() => compressForUpload(file(6_000_000, "image/jpeg"), { kind: "editorial" }, bad.d), /couldn’t read this image/);
    await assert.rejects(() => compressForUpload(file(10, "application/pdf"), { kind: "editorial" }, bad.d), ImageCompressionError);
    await assert.rejects(() => compressForUpload(file(0, "image/png"), { kind: "editorial" }, bad.d), /empty/);
    await assert.rejects(() => compressForUpload(file(200 * 1024 * 1024, "image/jpeg"), { kind: "editorial" }, bad.d), /too large/);
    const stuck = deps(() => 9_000_000);
    await assert.rejects(() => compressForUpload(file(20_000_000, "image/jpeg"), { kind: "editorial" }, stuck.d), /still larger than 5 MB/);
    assert.equal(stuck.calls.length, 25);
    const crash = deps(() => 1, { encode: async () => { throw new Error("canvas"); } });
    await assert.rejects(() => compressForUpload(file(6_000_000, "image/jpeg"), { kind: "editorial" }, crash.d), /Something went wrong/);
  });
});
