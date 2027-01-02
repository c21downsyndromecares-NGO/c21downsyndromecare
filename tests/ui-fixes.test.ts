import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VolunteerCarousel } from "../app/components/VolunteerCarousel";
import { calculatePreviewScale } from "../app/admin/ResponsivePagePreview";

const read = (path: string) => readFileSync(path, "utf8");

test("preview scale fits the available space including the frame border", () => {
  assert.equal(calculatePreviewScale(394, 848, 390, 844), 1);
  assert.equal(calculatePreviewScale(390, 1000, 390, 844), 386 / 390);
  assert.equal(calculatePreviewScale(1444, 454, 1440, 900), 0.5);
  assert.equal(calculatePreviewScale(0, 0, 390, 844), 0);
});

test("settings popover closes on outside pointer/mouse down and Escape", () => {
  const source = read("app/components/SettingsControls.tsx");
  assert.match(source, /addEventListener\("pointerdown"/);
  assert.match(source, /addEventListener\("mousedown"/);
  assert.match(source, /!controlsRef\.current\?\.contains\(target\)/);
  assert.match(source, /event\.key === "Escape"/);
});

test("route changes without a hash reset scroll instantly", () => {
  const source = read("app/components/RouteScrollReset.tsx");
  assert.match(source, /usePathname/);
  assert.match(source, /!window\.location\.hash/);
  assert.match(source, /behavior: "instant"/);
  assert.match(read("app/components/SiteFrame.tsx"), /<RouteScrollReset \/>/);
});

test("dark mode uses a transparent logo with no white card, including the footer", () => {
  const brand = read("app/components/Brand.tsx");
  assert.match(brand, /\[\[data-theme=dark\]_&\]:block/);
  assert.match(brand, /bg-transparent!/);
  const png = readFileSync("public/c21-logo-dark.png");
  assert.equal(png[25], 6, "dark logo must be RGBA (colour type 6)");
});

test("floating dock sits above the Netlify badge", () => {
  const match = read("app/lib/page-classes.ts").match(/floatingControls = "[^"]*bottom-\[(\d+)px\]/);
  assert.ok(match && Number(match[1]) >= 64);
});

test("volunteer carousel is accessible, keyboard/touch driven and respects reduced motion", () => {
  const source = read("app/components/VolunteerCarousel.tsx");
  assert.match(source, /aria-roledescription="carousel"/);
  assert.match(source, /ArrowLeft/);
  assert.match(source, /onTouchEnd/);
  assert.match(source, /prefers-reduced-motion: reduce/);
  assert.match(read("supabase/migrations/202612230001_c21_volunteer_profiles.sql"), /not published or consent_confirmed/);
});

test("carousel renders nothing without profiles and swaps long dot rows for a counter", () => {
  const render = (count: number) => renderToStaticMarkup(createElement(VolunteerCarousel, {
    volunteers: Array.from({ length: count }, (_, index) => ({ id: String(index), name: "Example", role: "Volunteer", image_url: "/c21-logo.png" })),
  }));
  assert.equal(render(0), "");
  assert.match(render(7), /aria-label="Show slide 7 of 7"/);
  assert.doesNotMatch(render(12), /Show slide/);
  assert.match(render(12), /1 of 12<\/p>/);
  assert.match(render(1), /object-cover object-top/);
});

test("carousel slides keep figure and caption semantics inside a labelled group", () => {
  const html = renderToStaticMarkup(createElement(VolunteerCarousel, {
    volunteers: [{ id: "1", name: "Example", role: "Volunteer", image_url: "/c21-logo.png" }],
  }));
  assert.match(html, /<div role="group" aria-roledescription="slide" aria-label="1 of 1"><figure[^>]*>[\s\S]*<figcaption[^>]*>[\s\S]*<\/figcaption><\/figure><\/div>/);
});
