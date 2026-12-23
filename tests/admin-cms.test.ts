import assert from "node:assert/strict";
import { test } from "node:test";
import { adminModules, roleCanAccess } from "../app/lib/admin-cms";
import { validateAdminRecord } from "../app/lib/admin-validation";
import { isAllowedImage } from "../app/lib/admin-media";

test("CMS access separates content, finance and safeguarding roles", () => {
  const tiers = adminModules.find((item) => item.id === "donation-tiers");
  const stories = adminModules.find((item) => item.id === "stories");
  const enrollments = adminModules.find((item) => item.id === "enrollments");
  assert.ok(tiers && stories && enrollments);
  assert.equal(roleCanAccess("editor", tiers.readRoles), false);
  assert.equal(roleCanAccess("finance", stories.readRoles), false);
  assert.equal(roleCanAccess("safeguarding", stories.readRoles), true);
  assert.equal(roleCanAccess("reviewer", enrollments.readRoles), true);
});

test("media validation checks byte signatures as well as MIME type and file size", () => {
  assert.equal(isAllowedImage("image/jpeg", 32, new Uint8Array([0xff, 0xd8, 0xff, 0x00])), true);
  assert.equal(isAllowedImage("image/png", 32, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), true);
  assert.equal(isAllowedImage("image/webp", 32, new TextEncoder().encode("RIFFxxxxWEBP")), true);
  assert.equal(isAllowedImage("image/png", 32, new Uint8Array([0xff, 0xd8, 0xff])), false);
  assert.equal(isAllowedImage("image/svg+xml", 32, new TextEncoder().encode("<svg/>")), false);
  assert.equal(isAllowedImage("image/jpeg", 5 * 1024 * 1024 + 1, new Uint8Array([0xff, 0xd8, 0xff])), false);
});

test("CMS validation rejects unsafe slugs and requires non-empty required content", () => {
  const cmsModule = adminModules.find((item) => item.id === "programs");
  assert.ok(cmsModule);
  const form = new FormData();
  form.set("slug", "../unsafe");
  form.set("title", "");
  form.set("summary", "Verified copy");
  form.set("description", "");
  form.set("category", "Education");
  form.set("availability", "open");
  form.set("status", "draft");
  const result = validateAdminRecord(cmsModule, form);
  assert.equal(result.ok, false);
});

test("NGN tiers convert to kobo and enabled monthly plans require a provider plan code", () => {
  const tierModule = adminModules.find((item) => item.id === "donation-tiers");
  const planModule = adminModules.find((item) => item.id === "donation-plans");
  assert.ok(tierModule && planModule);
  const tierForm = new FormData();
  tierForm.set("label", "Approved");
  tierForm.set("amount_ngn", "500");
  tierForm.set("position", "0");
  tierForm.set("enabled", "on");
  const tier = validateAdminRecord(tierModule, tierForm);
  assert.ok(tier.ok);
  assert.equal(tier.values.amount_kobo, 50_000);

  const planForm = new FormData();
  planForm.set("name", "Monthly plan");
  planForm.set("amount_ngn", "1000");
  planForm.set("interval", "monthly");
  planForm.set("enabled", "on");
  const plan = validateAdminRecord(planModule, planForm);
  assert.equal(plan.ok, false);
});

test("volunteer carousel records validate image URL, consent and ordering fields", () => {
  const cmsModule = adminModules.find((item) => item.id === "volunteer-profiles");
  assert.ok(cmsModule);
  assert.equal(cmsModule.canDelete, true);
  assert.equal(roleCanAccess("editor", cmsModule.writeRoles ?? []), true);
  assert.equal(roleCanAccess("finance", cmsModule.writeRoles ?? []), false);
  const build = (overrides: Record<string, string>) => {
    const form = new FormData();
    const values: Record<string, string> = { name: "Ada Obi", role: "Events volunteer", image_url: "https://abc.supabase.co/storage/v1/object/public/x/a.jpg", sort_order: "2", consent_confirmed: "on", published: "on", ...overrides };
    for (const [key, value] of Object.entries(values)) if (value !== "") form.set(key, value);
    return form;
  };
  const ok = validateAdminRecord(cmsModule, build({}));
  assert.equal(ok.ok, true);
  assert.equal(ok.ok && ok.values.sort_order, 2);
  for (const image_url of ["javascript:alert(1)", "http://abc.supabase.co/a.jpg", "https://evil.example/a.jpg", "//evil.example/a.jpg", "/../secret.png"]) {
    assert.equal(validateAdminRecord(cmsModule, build({ image_url })).ok, false, image_url);
  }
  assert.equal(validateAdminRecord(cmsModule, build({ consent_confirmed: "" })).ok, false);
  assert.equal(validateAdminRecord(cmsModule, build({ consent_confirmed: "", published: "" })).ok, true);
  assert.equal(validateAdminRecord(cmsModule, build({ sort_order: "-1" })).ok, false);
});
