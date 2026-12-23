import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(path, "utf8");
const css = read("app/globals.css");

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
  assert.match(css, /\[data-theme="dark"\] \.brand-logo-dark \{ display: block; background: transparent; \}/);
  assert.match(css, /\[data-theme="dark"\] \.footer-about \.brand-logo \{ background: transparent; \}/);
  const png = readFileSync("public/c21-logo-dark.png");
  assert.equal(png[25], 6, "dark logo must be RGBA (colour type 6)");
});

test("floating dock sits above the Netlify badge", () => {
  const match = css.match(/\.floating-controls \{[^}]*bottom: (\d+)px/);
  assert.ok(match && Number(match[1]) >= 64);
});

test("volunteer carousel is accessible, keyboard/touch driven and respects reduced motion", () => {
  const source = read("app/components/VolunteerCarousel.tsx");
  assert.match(source, /aria-roledescription="carousel"/);
  assert.match(source, /ArrowLeft/);
  assert.match(source, /onTouchEnd/);
  assert.match(source, /prefers-reduced-motion: reduce/);
  assert.match(source, /Our volunteers will be introduced here/);
  assert.match(read("supabase/migrations/202612230001_c21_volunteer_profiles.sql"), /not published or consent_confirmed/);
});
