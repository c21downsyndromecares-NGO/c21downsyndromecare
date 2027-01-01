import assert from "node:assert/strict";
import { test } from "node:test";
import { buildQuickTasks } from "../app/lib/admin-nav";
import { formatUpdated, publicPathForRoute, sectionStatus, slugify } from "../app/lib/admin-ux";

test("slugify produces web links the server accepts", () => {
  const valid = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  for (const title of ["Summer Family Day 2027!", "  Café & Crêpes  ", "Children’s Art — Week 1", "a".repeat(200)]) assert.match(slugify(title), valid);
  assert.equal(slugify("Summer Family Day 2027!"), "summer-family-day-2027");
  assert.equal(slugify("Café & Crêpes"), "cafe-and-crepes");
  assert.equal(slugify("Children’s Art — Week 1"), "childrens-art-week-1");
  assert.equal(slugify("!!!"), "");
  assert.ok(slugify("word ".repeat(40)).length <= 80);
});

test("section status tells editors whether visitors can see their changes", () => {
  const live = { title: "A" };
  assert.equal(sectionStatus({ published: live, saved: live, editing: { title: "A" } }).label, "Live on website");
  assert.equal(sectionStatus({ published: live, saved: { title: "B" }, editing: { title: "B" } }).label, "Unpublished changes");
  assert.equal(sectionStatus({ published: null, saved: { title: "B" }, editing: { title: "B" } }).status, "draft-only");
  assert.equal(sectionStatus({ published: null, saved: null, editing: null }).status, "original");
});

test("public page links and timestamps", () => {
  assert.equal(publicPathForRoute("/about"), "/about");
  assert.equal(publicPathForRoute("*"), "/");
  assert.equal(formatUpdated("not a date"), null);
  assert.equal(formatUpdated(null), null);
  assert.match(formatUpdated("2027-01-01T09:30:00Z") ?? "", /2027/);
});

test("quick tasks only link to places the role can open", () => {
  const owner = buildQuickTasks("owner").map((task) => task.label);
  assert.ok(owner.includes("Edit the Home page") && owner.includes("Upload a photo") && owner.includes("Add an event"));
  assert.deepEqual(buildQuickTasks("nobody"), []);
});
