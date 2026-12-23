import assert from "node:assert/strict";
import { test } from "node:test";
import { consentErrorMessage, parseConsentRequest } from "../app/lib/media-consent";
import { hiddenVolunteerPortraits } from "../app/lib/volunteer-visibility";

const id = "11111111-1111-4111-8111-111111111111";

test("consent request needs a valid asset and subject name", () => {
  assert.equal(parseConsentRequest({ mediaId: "nope", subjectName: "Ada", purpose: "", publish: true }).ok, false);
  const blank = parseConsentRequest({ mediaId: id, subjectName: "  ", purpose: "", publish: true });
  assert.ok(!blank.ok && /who is pictured/i.test(blank.error));
  const ok = parseConsentRequest({ mediaId: id, subjectName: "  Ada  ", purpose: "Carousel", publish: false });
  assert.ok(ok.ok && ok.value.subjectName === "Ada" && ok.value.publish === false);
  assert.equal(parseConsentRequest({ mediaId: id, subjectName: "x".repeat(121), purpose: "", publish: true }).ok, false);
});

test("consent database errors become plain English", () => {
  assert.match(consentErrorMessage("alt text required to publish"), /alternative text/i);
  assert.match(consentErrorMessage("boom: select * from x"), /Consent could not be recorded/);
});

test("banner helper returns volunteer and asset ids for one-click publish", () => {
  const rows = [
    { id: "v1", name: "Emmanuel", published: true, media_asset_id: id, image_url: null },
    { id: "v2", name: "Visible", published: true, media_asset_id: "22222222-2222-4222-8222-222222222222", image_url: null },
    { id: "v3", name: "Draft", published: false, media_asset_id: id, image_url: null },
  ];
  assert.deepEqual(hiddenVolunteerPortraits(rows, new Set(["22222222-2222-4222-8222-222222222222"])), [{ id: "v1", name: "Emmanuel", mediaAssetId: id }]);
});
