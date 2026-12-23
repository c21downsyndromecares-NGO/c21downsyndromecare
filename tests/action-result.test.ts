import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDatabaseError, networkMessage, postJson } from "../app/lib/action-result";
import { localSaveProblem } from "../app/lib/admin-form-checks";

test("formatDatabaseError maps check constraints, unique, permission and unknown errors", () => {
  const check = (name: string) => formatDatabaseError({ code: "23514", message: `new row for relation "volunteer_profiles" violates check constraint "${name}"` });
  assert.equal(check("volunteer_profiles_has_image"), "A photo upload or valid photo URL is required.");
  assert.equal(check("volunteer_profiles_publish_requires_consent"), "Documented consent must be confirmed before publishing.");
  assert.equal(check("volunteer_profiles_image_url_check"), "Photo URL must be a https://*.supabase.co storage URL or a /path on this site.");
  assert.equal(formatDatabaseError({ code: "23505", message: 'duplicate key value violates unique constraint "volunteer_profiles_external_id_key"' }), "A record with this identifier already exists.");
  assert.match(formatDatabaseError({ code: "42501", message: "x" }), /do not have permission.*sign in again/);
  assert.match(formatDatabaseError({ message: 'new row violates row-level security policy for table "media_assets"' }), /permission/);
  assert.match(formatDatabaseError({ message: "enforce_media_publication_consent: consent missing" }), /publication consent record/);
  assert.equal(formatDatabaseError({ code: "XX000", message: "select * from secret_table" }), "The record was not saved. Check the entry and try again.");
});

test("volunteer save is blocked without a photo; a chosen file uploads on Save", () => {
  const data = new FormData(); data.set("media_asset_id", ""); data.set("image_url", "  ");
  assert.match(localSaveProblem("volunteer-profiles", data, false) ?? "", /choose a photo.*valid photo URL/);
  assert.equal(localSaveProblem("volunteer-profiles", data, true), null); // chosen file is uploaded automatically on Save
  data.set("image_url", "/team/ada.png");
  assert.equal(localSaveProblem("volunteer-profiles", data, false), null);
  assert.equal(localSaveProblem("inquiries", new FormData(), false), null);
});

test("postJson returns structured errors for network failures and non-JSON pages", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = (async () => { throw new TypeError("Failed to fetch"); }) as never;
    assert.deepEqual(await postJson("/x", {}, "fallback"), { ok: false, error: networkMessage });
    globalThis.fetch = (async () => new Response("<html>oops</html>", { status: 500 })) as never;
    const html = await postJson("/x", {}, "We could not send.");
    assert.equal(html.ok, false);
    if (!html.ok) assert.match(html.error, /We could not send\./);
    globalThis.fetch = (async () => Response.json({ error: "Bad email." }, { status: 400 })) as never;
    assert.deepEqual(await postJson("/x", {}, "fb"), { ok: false, error: "Bad email." });
    globalThis.fetch = (async () => Response.json({ authorizationUrl: "u" })) as never;
    assert.deepEqual(await postJson("/x", {}, "fb"), { ok: true, data: { authorizationUrl: "u" } });
  } finally { globalThis.fetch = original; }
});
