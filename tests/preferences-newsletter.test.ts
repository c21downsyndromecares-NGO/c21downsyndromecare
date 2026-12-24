import assert from "node:assert/strict";
import { test } from "node:test";
import { newsletterSchema } from "../app/lib/newsletter";
import { readFontScale, readPrivacyPreferences, readThemeMode, resolveTheme, shouldLoadTawk } from "../app/lib/preferences";
import { createRobotsMetadata, createStaticSitemapEntries, staticPublicRoutes } from "../app/lib/public-metadata";

function storage(values: Record<string, string> = {}) {
  return { getItem: (key: string) => values[key] ?? null };
}

test("theme and font preferences validate stored values and resolve system mode", () => {
  assert.equal(readThemeMode(storage({ "c21-theme": "dark" })), "dark");
  assert.equal(readThemeMode(storage({ "c21-theme": "invalid" })), "system");
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(readFontScale(storage({ "c21-font-scale": "125%" })), "125%");
  assert.equal(readFontScale(storage({ "c21-font-scale": "200%" })), "100%");
});

test("privacy preference parsing fails safely and Tawk requires explicit consent, public route and valid env IDs", () => {
  assert.deepEqual(readPrivacyPreferences(storage()), { supportChat: false });
  assert.deepEqual(readPrivacyPreferences(storage({ "c21-privacy-preferences": "not-json" })), { supportChat: false });
  const consented = { supportChat: true };
  assert.equal(shouldLoadTawk(consented, "property-1", "widget_2", "/about"), true);
  assert.equal(shouldLoadTawk({ supportChat: false }, "property-1", "widget_2", "/"), false);
  assert.equal(shouldLoadTawk(consented, undefined, "widget_2", "/"), false);
  assert.equal(shouldLoadTawk(consented, "property-1", "widget_2", "/admin/audit"), false);
  assert.equal(shouldLoadTawk(consented, "bad/property", "widget_2", "/"), false);
});

test("newsletter validation normalizes email and requires explicit consent", () => {
  assert.deepEqual(newsletterSchema.parse({ email: " User@Example.com ", consent: true }), {
    email: "user@example.com",
    consent: true,
    website: "",
  });
  assert.equal(newsletterSchema.safeParse({ email: "not-an-email", consent: true }).success, false);
  assert.equal(newsletterSchema.safeParse({ email: "person@example.com", consent: false }).success, false);
  assert.equal(newsletterSchema.safeParse({ email: "person@example.com", consent: true, website: "bot" }).data?.website, "bot");
});

test("robots rules disallow admin and API while static sitemap covers the public routes", () => {
  const robots = createRobotsMetadata("https://example.org");
  assert.deepEqual(robots.rules, [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] }]);
  assert.equal(robots.sitemap, "https://example.org/sitemap.xml");
  const entries = createStaticSitemapEntries("https://example.org");
  const urls = entries.map(({ url }) => url);
  for (const route of ["/", "/about", "/programs", "/volunteer", "/donate", "/privacy", "/terms", "/safeguarding", "/search", "/donate/callback", "/donate/verify"]) {
    assert.ok(urls.includes(`https://example.org${route}`), `${route} is included`);
  }
  assert.equal(urls.length, staticPublicRoutes.length);
  assert.equal(urls.some((url) => url.includes("/admin")), false);
});
