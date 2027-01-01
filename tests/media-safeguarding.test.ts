import assert from "node:assert/strict";
import { test } from "node:test";
import {
  deleteMedia, evaluateMediaPublication, replaceMedia, saveMediaMetadata, setMediaPublication, uploadPreparedMedia,
  type ConsentSummary, type MediaAsset, type MediaDeps,
} from "../app/lib/media-service";

const goodConsent: ConsentSummary = { id: "c1", consent_type: "publication", subject_type: "media", granted: true, guardian_confirmed: false, withdrawn_at: null };

function harness(assetOverrides: Partial<MediaAsset> = {}, consent: ConsentSummary | null = goodConsent, references = 0) {
  const state = {
    asset: { id: "m1", storage_path: "u/old.png", mime_type: "image/png", alt_text: "A classroom", decorative: false, published: false, consent_record_id: "c1", archived_at: null, ...assetOverrides } as MediaAsset | null,
    objects: new Set(["u/old.png"]),
    audits: [] as { action: string; details: Record<string, unknown> }[],
    failUpdate: false,
    failRemoveOld: false,
  };
  const deps: MediaDeps = {
    getAsset: async () => state.asset,
    getConsent: async () => consent,
    countReferences: async () => references,
    updateAsset: async (_id, patch) => { if (state.failUpdate || !state.asset) return false; state.asset = { ...state.asset, ...patch } as MediaAsset; return true; },
    deleteAsset: async () => { state.asset = null; return true; },
    uploadObject: async (path) => { state.objects.add(path); return true; },
    removeObject: async (path) => { if (state.failRemoveOld && path === "u/old.png") return false; return state.objects.delete(path); },
    audit: async (action, _id, details) => { state.audits.push({ action, details }); return true; },
  };
  return { state, deps };
}

test("publishing is blocked without verified, active safeguarding consent", async () => {
  const cases: [string, Partial<MediaAsset>, ConsentSummary | null][] = [
    ["no consent linked", { consent_record_id: null }, null],
    ["consent record missing", {}, null],
    ["consent withdrawn", {}, { ...goodConsent, withdrawn_at: "2026-01-01T00:00:00Z" }],
    ["consent not granted", {}, { ...goodConsent, granted: false }],
    ["wrong consent type", {}, { ...goodConsent, consent_type: "marketing" }],
    ["child without guardian confirmation", {}, { ...goodConsent, subject_type: "child" }],
    ["archived asset", { archived_at: "2026-01-01T00:00:00Z" }, goodConsent],
    ["missing alt text", { alt_text: " " }, goodConsent],
  ];
  for (const [name, asset, consent] of cases) {
    const { state, deps } = harness(asset, consent);
    const result = await setMediaPublication(deps, "m1", true);
    assert.equal(result.ok, false, name);
    assert.equal(state.asset?.published, false, `${name} must remain private`);
    assert.equal(state.audits.at(-1)?.action, "media.publish_blocked", name);
  }
});

test("upload persists optimized dimensions and derivatives while staying private", async () => {
  const { state, deps } = harness();
  let inserted: Record<string, unknown> | undefined;
  const result = await uploadPreparedMedia({ ...deps, insertAsset: async (data) => { inserted = data; return "new"; } }, {
    path: "u/new.webp", bytes: new ArrayBuffer(100), width: 960, height: 480, originalBytes: 1000,
    derivatives: [{ path: "u/new.webp.480.webp", width: 480, height: 240, byte_size: 30, bytes: new ArrayBuffer(30) }],
  }, { alt_text: "Classroom", caption: "", decorative: false, uploaded_by: "u" });
  assert.equal(result.ok, true);
  assert.equal(inserted?.published, false);
  assert.equal(inserted?.mime_type, "image/webp");
  assert.equal(inserted?.width, 960);
  assert.equal(inserted?.height, 480);
  assert.equal(inserted?.byte_size, 1000);
  assert.equal(inserted?.optimized_byte_size, 100);
  assert.deepEqual(inserted?.derivatives, [{ path: "u/new.webp.480.webp", width: 480, height: 240, byte_size: 30 }]);
  assert.equal(state.objects.has("u/new.webp.480.webp"), true);
});

test("failed upload metadata persistence removes every new object", async () => {
  const { state, deps } = harness();
  const result = await uploadPreparedMedia({ ...deps, insertAsset: async () => null }, {
    path: "u/new.webp", bytes: new ArrayBuffer(100), width: 960, height: 480, originalBytes: 1000,
    derivatives: [{ path: "u/new.webp.480.webp", width: 480, height: 240, byte_size: 30, bytes: new ArrayBuffer(30) }],
  }, { alt_text: "Classroom", caption: "", decorative: false, uploaded_by: "u" });
  assert.equal(result.ok, false);
  assert.deepEqual([...state.objects], ["u/old.png"]);
});

test("publishing succeeds with active consent (and guardian confirmation for children) and is audited", async () => {
  const { state, deps } = harness();
  assert.equal((await setMediaPublication(deps, "m1", true)).ok, true);
  assert.equal(state.asset?.published, true);
  assert.equal(state.audits.at(-1)?.action, "media.publish");
  assert.deepEqual(evaluateMediaPublication({ alt_text: "x", decorative: false, archived_at: null, consent_record_id: "c1" }, { ...goodConsent, subject_type: "child", guardian_confirmed: true }), { ok: true });
});

test("published media cannot be re-pointed at invalid consent", async () => {
  const { state, deps } = harness({ published: true });
  const result = await saveMediaMetadata(deps, "m1", { alt_text: "A classroom", caption: "", decorative: false, consent_record_id: null });
  assert.equal(result.ok, false);
  assert.equal(state.asset?.consent_record_id, "c1");
});

test("replacement removes the orphaned object, returns media to private and audits", async () => {
  const { state, deps } = harness({ published: true });
  const result = await replaceMedia(deps, "m1", { bytes: new ArrayBuffer(4), type: "image/png", newPath: "u/new.png" });
  assert.equal(result.ok, true);
  assert.deepEqual([...state.objects], ["u/new.png"]);
  assert.equal(state.asset?.storage_path, "u/new.png");
  assert.equal(state.asset?.published, false);
  assert.equal(state.audits.at(-1)?.action, "media.replace");
});

test("failed replacement cleans up the new upload and keeps the original", async () => {
  const { state, deps } = harness();
  state.failUpdate = true;
  const result = await replaceMedia(deps, "m1", { bytes: new ArrayBuffer(4), type: "image/png", newPath: "u/new.png" });
  assert.equal(result.ok, false);
  assert.deepEqual([...state.objects], ["u/old.png"]);
});

test("replacement persists dimensions and variants, and removes all old objects", async () => {
  const old = { path: "u/old.png.480.webp", width: 480, height: 240, byte_size: 5 };
  const { state, deps } = harness({ derivatives: [old] });
  state.objects.add(old.path);
  const next = { path: "u/new.webp.480.webp", width: 480, height: 240, byte_size: 3, bytes: new ArrayBuffer(3) };
  const result = await replaceMedia(deps, "m1", { bytes: new ArrayBuffer(4), type: "image/webp", newPath: "u/new.webp", derivatives: [next], width: 960, height: 480, byteSize: 100 });
  assert.equal(result.ok, true);
  assert.deepEqual(state.asset?.derivatives, [{ path: next.path, width: 480, height: 240, byte_size: 3 }]);
  assert.equal((state.asset as MediaAsset & { width: number }).width, 960);
  assert.deepEqual([...state.objects].sort(), [next.path, "u/new.webp"].sort());
});

test("a failed derivative upload removes earlier new objects", async () => {
  const { state, deps } = harness();
  const upload = deps.uploadObject;
  deps.uploadObject = async (path, bytes, type) => path.endsWith(".480.webp") ? false : upload(path, bytes, type);
  const result = await replaceMedia(deps, "m1", {
    bytes: new ArrayBuffer(4), type: "image/webp", newPath: "u/new.webp",
    derivatives: [{ path: "u/new.webp.480.webp", width: 480, height: 240, byte_size: 3, bytes: new ArrayBuffer(3) }],
  });
  assert.equal(result.ok, false);
  assert.deepEqual([...state.objects], ["u/old.png"]);
});

test("an old object that cannot be removed is reported and audited, not hidden", async () => {
  const { state, deps } = harness();
  state.failRemoveOld = true;
  const result = await replaceMedia(deps, "m1", { bytes: new ArrayBuffer(4), type: "image/png", newPath: "u/new.png" });
  assert.equal(result.ok && Boolean(result.warning), true);
  assert.equal(state.audits.at(-1)?.details.old_object_removed, false);
});

test("deletion requires an unpublished, unreferenced asset and removes the Storage object", async () => {
  assert.equal((await deleteMedia(harness({ published: true }).deps, "m1")).ok, false);
  const inUse = harness({}, goodConsent, 2);
  assert.equal((await deleteMedia(inUse.deps, "m1")).ok, false);
  assert.ok(inUse.state.asset && inUse.state.objects.has("u/old.png"));

  const { state, deps } = harness();
  assert.equal((await deleteMedia(deps, "m1")).ok, true);
  assert.equal(state.asset, null);
  assert.equal(state.objects.size, 0);
  assert.equal(state.audits.at(-1)?.action, "media.delete");
});
