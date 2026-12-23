import assert from "node:assert/strict";
import { test } from "node:test";
import { getAdminModule } from "../app/lib/admin-cms";
import { validateAdminRecord } from "../app/lib/admin-validation";

const volunteers = getAdminModule("volunteer-profiles")!;
function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
const base = { name: "  Ada  ", role: " Mentor ", sort_order: "0", media_asset_id: "11111111-1111-4111-8111-111111111111", image_url: "   " };

test("normalises blanks to null and trims text", () => {
  const result = validateAdminRecord(volunteers, form(base));
  assert.ok(result.ok);
  if (result.ok) {
    assert.equal(result.values.name, "Ada"); assert.equal(result.values.role, "Mentor");
    assert.equal(result.values.image_url, null); assert.equal(result.values.published, false);
    assert.ok(!("external_id" in result.values) || result.values.external_id === null);
  }
});

test("defaults a blank display order to 0", () => {
  const result = validateAdminRecord(volunteers, form({ ...base, sort_order: "" }));
  assert.ok(result.ok);
});

test("rejects a missing photo, empty or over-long names, and bad URLs", () => {
  assert.equal(validateAdminRecord(volunteers, form({ ...base, media_asset_id: "" })).ok, false);
  assert.equal(validateAdminRecord(volunteers, form({ ...base, name: "   " })).ok, false);
  assert.equal(validateAdminRecord(volunteers, form({ ...base, role: "x".repeat(121) })).ok, false);
  assert.equal(validateAdminRecord(volunteers, form({ ...base, media_asset_id: "", image_url: "http://evil.test/a.png" })).ok, false);
  assert.equal(validateAdminRecord(volunteers, form({ ...base, media_asset_id: "", image_url: "/a/../b.png" })).ok, false);
  assert.equal(validateAdminRecord(volunteers, form({ ...base, media_asset_id: "", image_url: "/team/ada.png" })).ok, true);
});

test("rejects publishing without documented consent", () => {
  const result = validateAdminRecord(volunteers, form({ ...base, published: "on" }));
  assert.equal(result.ok, false);
  assert.ok(validateAdminRecord(volunteers, form({ ...base, published: "on", consent_confirmed: "on" })).ok);
});


test("flags published volunteers whose uploaded portrait is still unpublished", async () => {
  const { volunteersHiddenByPortrait } = await import("../app/lib/volunteer-visibility");
  const rows = [
    { name: "Emmanuel", published: true, media_asset_id: "a", image_url: null },
    { name: "Ada", published: true, media_asset_id: "b", image_url: null },
    { name: "Draft", published: false, media_asset_id: "c", image_url: null },
    { name: "Fallback", published: true, media_asset_id: "d", image_url: "/team/f.png" },
  ];
  assert.deepEqual(volunteersHiddenByPortrait(rows, new Set(["b"])), ["Emmanuel"]);
});
