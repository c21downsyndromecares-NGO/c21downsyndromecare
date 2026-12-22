import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { canPublishSlot, duplicateGroups, findAsset, manifestViolations, mediaAssets, mediaSlots } from "../app/lib/media-manifest";
import { isSafeSvg, sanitizeSvg } from "../app/lib/svg-sanitize";
import { findSlot } from "../app/lib/cms-sections";
import type { ConsentSummary } from "../app/lib/media-service";

const consent: ConsentSummary = { id: "c1", consent_type: "publication", subject_type: "media", granted: true, guardian_confirmed: false, withdrawn_at: null };
const media = { alt_text: "Alt", decorative: false, archived_at: null, consent_record_id: "c1" };

test("manifest files exist and match their recorded SHA-256 prefixes", () => {
  for (const asset of mediaAssets) {
    for (const file of asset.files) {
      assert.ok(existsSync(file), `${file} exists`);
      assert.equal(createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 10), asset.hash, file);
    }
  }
});

test("duplicates are grouped and slots map to registered CMS sections", () => {
  assert.ok(duplicateGroups().some((group) => group.files.includes("public/logo192.png") && group.files.includes("public/logo512.png")));
  for (const slot of mediaSlots) {
    assert.ok(findAsset(slot.assetHash), `${slot.id} asset`);
    assert.match(slot.aspectRatio, /^\d+ \/ \d+$/);
    assert.ok(slot.sizes.length > 0);
    if (slot.route === "*") assert.ok(findSlot("*", slot.section), `${slot.id} section`);
  }
  assert.equal(new Set(mediaSlots.map((slot) => slot.id)).size, mediaSlots.length);
});

test("no consent-required slot is public and unconsented photos cannot be published", () => {
  assert.deepEqual(manifestViolations(), []);
  const photoSlot = mediaSlots.find((slot) => findAsset(slot.assetHash)?.consent === "required")!;
  assert.equal(photoSlot.visibility, "private");
  assert.equal(canPublishSlot(photoSlot, null, null).ok, false);
  assert.equal(canPublishSlot(photoSlot, { ...media, consent_record_id: null }, null).ok, false);
  assert.equal(canPublishSlot(photoSlot, media, { ...consent, withdrawn_at: "2026-01-01" }).ok, false);
  assert.equal(canPublishSlot(photoSlot, media, consent).ok, true);
  assert.equal(canPublishSlot(mediaSlots.find((slot) => slot.id === "header-logo")!, null, null).ok, true);
});

test("SVG sanitiser removes scripts, handlers, foreign objects and external references", () => {
  const dirty = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script><foreignObject><div>x</div></foreignObject><a href="javascript:alert(1)"><path d="M0 0h1" fill="url(https://evil.example/x)"/></a><image href="https://evil.example/a.png"/><rect onclick='x()' width="1"/></svg>`;
  const clean = sanitizeSvg(dirty);
  assert.equal(isSafeSvg(clean), true, clean);
  assert.doesNotMatch(clean, /script|foreignObject|onload|onclick|javascript:|evil\.example/i);
  assert.match(clean, /<path/);
  assert.equal(isSafeSvg("<div></div>"), false);
  assert.equal(isSafeSvg(sanitizeSvg(readFileSync("src/assets/map.svg", "utf8"))), true);
});
