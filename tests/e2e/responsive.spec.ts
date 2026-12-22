import { expect, test, type Page } from "@playwright/test";

const viewports = [
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
];

// Static public routes. Dynamic [slug] routes require published CMS data; list them in E2E_DYNAMIC_ROUTES to include them.
const publicRoutes = [
  "/", "/about", "/programs", "/donate", "/stories", "/events", "/resources", "/get-involved", "/volunteer",
  "/partner", "/contact", "/faq", "/privacy", "/terms", "/accessibility", "/safeguarding", "/search",
  "/donate/success", "/donate/verify",
  ...(process.env.E2E_DYNAMIC_ROUTES?.split(",").map((route) => route.trim()).filter(Boolean) ?? []),
];

// Unauthenticated runs cover the sign-in view and guarded redirects; set E2E_ADMIN_STORAGE_STATE to cover the signed-in shell.
const adminRoutes = [
  "/admin", "/admin/media", "/admin/email-templates", "/admin/sections",
  ...(process.env.E2E_ADMIN_STORAGE_STATE ? ["/admin/sections?route=%2Fabout", "/admin/sections?route=*", "/admin/pages", "/admin/programs", "/admin/consent", "/admin/audit"] : []),
];
// Static fixture of the signed-in shell (sidebar/drawer, section card, live and history panels); served only when the server runs with E2E_ADMIN_FIXTURE=1.
const adminFixtureRoute = "/admin/layout-check";
const adminStorageState = process.env.E2E_ADMIN_STORAGE_STATE;

async function audit(page: Page, route: string) {
  const problems: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") problems.push(`console: ${message.text()}`); });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  page.on("requestfailed", (request) => problems.push(`requestfailed: ${request.url()} ${request.failure()?.errorText}`));
  page.on("response", (response) => { if (response.status() >= 400 && response.request().resourceType() !== "document") problems.push(`http ${response.status()}: ${response.url()}`); });
  const response = await page.goto(route, { waitUntil: "networkidle" });
  expect(response?.status(), `${route} should respond successfully`).toBeLessThan(400);
  await page.evaluate(async () => {
    document.querySelectorAll("img").forEach((img) => { img.loading = "eager"; });
    await Promise.all([...document.images].map((img) => img.complete ? null : new Promise((resolve) => { img.onload = img.onerror = () => resolve(null); })));
  });

  const overflow = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth, body: document.body.scrollWidth }));
  expect(overflow.scroll, `${route} horizontal overflow`).toBeLessThanOrEqual(overflow.client);
  expect(overflow.body, `${route} body horizontal overflow`).toBeLessThanOrEqual(overflow.client);

  const brokenImages = await page.evaluate(() => [...document.images].filter((img) => !(img.complete && img.naturalWidth > 0)).map((img) => img.currentSrc || img.src));
  expect(brokenImages, `${route} images failed to load`).toEqual([]);

  const boxes = await page.evaluate(() => {
    const visible = (el: Element) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
    return [...document.querySelectorAll("header a, header button, nav a, nav button")].filter(visible).map((el) => {
      const r = el.getBoundingClientRect();
      return { label: (el.textContent || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 40), x: r.x, y: r.y, w: r.width, h: r.height };
    });
  });
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i]; const b = boxes[j];
      const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      expect(overlapX > 1 && overlapY > 1, `${route}: navigation items "${a.label}" and "${b.label}" overlap`).toBe(false);
    }
  }
  expect(problems, `${route} console/page/network errors`).toEqual([]);
}

async function checkPrimaryNav(page: Page, width: number) {
  await page.goto("/");
  const labels = ["Home", "About", "Contact", "Volunteer", "Projects", "Articles", "FAQ"];
  if (width > 900) {
    const tops = await page.$$eval(".desktop-nav a", (els) => els.map((el) => ({ label: el.textContent?.trim(), top: Math.round(el.getBoundingClientRect().top), height: el.getBoundingClientRect().height })));
    expect(tops.map((item) => item.label)).toEqual(labels);
    expect(new Set(tops.map((item) => item.top)).size, "desktop nav links must share one row").toBe(1);
    expect(Math.max(...tops.map((item) => item.height)), "nav labels must not wrap").toBeLessThan(40);
  } else {
    await page.getByRole("button", { name: "Open menu" }).click();
    expect(await page.$$eval("#mobile-navigation > a", (els) => els.map((el) => el.textContent?.trim()))).toEqual([...labels, "Donate"]);
  }
}

async function checkAdminShell(page: Page, width: number) {
  await audit(page, adminFixtureRoute);
  const nav = page.locator("#admin-nav-panel");
  if (width > 1023) {
    await expect(nav, "sidebar visible on desktop").toBeVisible();
    await expect(page.getByRole("button", { name: /^(Menu|Close menu)$/ })).toBeHidden();
    return;
  }
  const toggle = page.getByRole("button", { name: "Menu" });
  await expect(nav, "drawer closed by default").toBeHidden();
  await toggle.click();
  await expect(nav).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "open drawer must not cause horizontal overflow").toBeLessThanOrEqual(0);
  await page.keyboard.press("Escape");
  await expect(nav).toBeHidden();
}

for (const viewport of viewports) {
  test(`admin shell fixture ${viewport.width}x${viewport.height}`, async ({ page }) => {
    test.skip(Boolean(process.env.E2E_BASE_URL) && !process.env.E2E_ADMIN_FIXTURE, "External server without E2E_ADMIN_FIXTURE=1");
    await page.setViewportSize(viewport);
    await checkAdminShell(page, viewport.width);
  });
  test(`primary navigation order and layout ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await checkPrimaryNav(page, viewport.width);
  });
  test.describe(`public ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });
    for (const route of publicRoutes) {
      test(route, async ({ page }) => { await audit(page, route); });
    }
  });
  test.describe(`admin ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, ...(adminStorageState ? { storageState: adminStorageState } : {}) });
    for (const route of adminRoutes) {
      test(route, async ({ page }) => { await audit(page, route); });
    }
  });
}
