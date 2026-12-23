import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPlan, planAsset, slugFor, type ContentfulExport } from "../app/lib/contentful-import";

const file = (url: string, contentType = "image/webp", size = 1000) => ({ "en-US": { url, fileName: "a.webp", contentType, details: { size } } });
const data: ContentfulExport = {
  assets: [
    { sys: { id: "A1" }, fields: { file: file("//images.ctfassets.net/s/A1/h/a.webp") } },
    { sys: { id: "A2" }, fields: { file: file("//evil.example/a.webp") } },
    { sys: { id: "A3" }, fields: { file: file("//images.ctfassets.net/s/A3/h/a.webp", "image/webp", 6_000_000) } },
    { sys: { id: "A4" }, fields: {} },
  ],
  entries: [
    { sys: { id: "V1", contentType: { sys: { id: "volunteers" } }, publishedVersion: 2 }, fields: { volunteerName: { "en-US": " Ada " }, volunteerRole: { "en-US": "Lead" }, volunteerImage: { "en-US": { sys: { id: "A1" } } } } },
    { sys: { id: "B1", contentType: { sys: { id: "blog" } } }, fields: { blogTitle: { "en-US": "Hello World" }, blogDescription: { "en-US": "Body" } } },
    { sys: { id: "F1", contentType: { sys: { id: "faq" } }, publishedVersion: 1 }, fields: { question: { "en-US": "Q" }, answer: { "en-US": "A" } } },
    { sys: { id: "X1", contentType: { sys: { id: "unknown" } }, publishedVersion: 1 }, fields: {} },
  ],
};

test("import plan is deterministic and never publishes imported people or posts", () => {
  const plan = buildPlan(data);
  assert.deepEqual(buildPlan(data), plan);
  assert.equal(plan.volunteers[0].external_id, "contentful:volunteers:V1");
  assert.equal(plan.volunteers[0].name, "Ada");
  assert.equal(plan.volunteers[0].published, false);
  assert.equal(plan.volunteers[0].consent_confirmed, false);
  assert.equal(plan.resources[0].status, "draft");
  assert.equal(plan.staged[0].content_type, "faq");
  assert.equal(plan.draftsSkipped, 1);
  assert.deepEqual(plan.ignored.map((item) => item.type), ["unknown"]);
});

test("assets get deterministic paths and unsafe or oversize files are skipped", () => {
  const plan = buildPlan(data).assets;
  assert.equal("storagePath" in plan[0] && plan[0].storagePath, "contentful/A1.webp");
  assert.equal("storagePath" in plan[0] && plan[0].label, "Portrait of Ada");
  assert.deepEqual(plan.slice(1).map((asset) => "skipped" in asset && asset.skipped), ["unexpected host", "larger than 5 MB", "no file"]);
  assert.equal("skipped" in planAsset(data.assets[1], new Map()), true);
  assert.equal(slugFor("Hello World", "B1"), slugFor("Hello World", "B1"));
  assert.notEqual(slugFor("Hello World", "B1"), slugFor("Hello World", "B2"));
});
