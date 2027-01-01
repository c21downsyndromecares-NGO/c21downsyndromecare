import { expect, test, type Locator, type Page } from "@playwright/test";

test.skip(Boolean(process.env.E2E_BASE_URL) && !process.env.E2E_ADMIN_FIXTURE, "External server without E2E_ADMIN_FIXTURE=1");

const shotDir = process.env.HEALTH_SHOT_DIR;
const viewports = [{ name: "desktop", width: 1440, height: 900 }, { name: "mobile", width: 390, height: 844 }, { name: "small", width: 360, height: 800 }];

const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

async function contrast(locator: Locator) {
  return locator.evaluate((element) => {
    // Tailwind v4 computes oklch() colours, so rasterise each one to sRGB first.
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const parse = (value: string) => { context.clearRect(0, 0, 1, 1); context.fillStyle = value; context.fillRect(0, 0, 1, 1); return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const lum = ([r, g, b]: number[]) => { const c = [r, g, b].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const style = getComputedStyle(element);
    const [a, b] = [lum(parse(style.color)), lum(parse(style.backgroundColor))].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });
}

for (const viewport of viewports) {
  test.describe(`admin dashboard ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test("healthy: no alert banner, heading and cards above the fold, uniform cards", async ({ page }) => {
      const problems: string[] = [];
      page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
      page.on("pageerror", (error) => problems.push(error.message));
      await page.goto("/admin/layout-check/dashboard");
      await expect(page.getByTestId("health-card-status")).toHaveText("All 7 systems healthy");
      await expect(page.getByTestId("admin-alert-banner")).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "What would you like to do?" })).toBeInViewport();
      await expect(page.getByTestId("admin-card").first()).toBeInViewport();
      await expect(page.getByTestId("incidents-card-count")).toHaveText("0 unresolved");
      await expect(page.locator('a[data-testid^="admin-card"]')).toHaveCount(9);
      const boxes = await page.locator('a[data-testid^="admin-card"]').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top + window.scrollY), height: Math.round(r.height), width: r.width, radius: getComputedStyle(el).borderRadius }; }));
      for (const box of boxes) {
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.radius).toBe(boxes[0].radius);
      }
      for (const top of new Set(boxes.map((box) => box.top))) {
        const row = boxes.filter((box) => box.top === top);
        expect(new Set(row.map((box) => box.height)).size, "equal card heights per row").toBe(1);
      }
      await page.getByTestId("admin-card").first().focus();
      expect(await page.getByTestId("admin-card").first().evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");
      expect(await noOverflow(page)).toBe(true);
      if (shotDir) await page.screenshot({ path: `${shotDir}/admin-healthy-${viewport.name}.png` });
      expect(problems).toEqual([]);
    });

    test("degraded: banner appears at the top with a high-contrast Inspect Health action", async ({ page }) => {
      await page.goto("/admin/layout-check/dashboard?health=degraded");
      const banner = page.getByTestId("admin-alert-banner");
      await expect(banner).toBeVisible();
      await expect(banner).toContainText("Newsletter & Subscriber System");
      await expect(banner.getByRole("link", { name: "Inspect Health" })).toHaveAttribute("href", "/admin/health");
      await expect(banner.getByRole("link", { name: "View Incidents" })).toHaveCount(0);
      expect(await contrast(banner)).toBeGreaterThanOrEqual(4.5);
      expect(await contrast(banner.getByRole("link", { name: "Inspect Health" }))).toBeGreaterThanOrEqual(4.5);
      const box = (await banner.getByRole("link", { name: "Inspect Health" }).boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      await expect(page.getByRole("heading", { name: "What would you like to do?" })).toBeInViewport();
      await expect(page.getByTestId("health-card-status")).toContainText("2 issues need attention");
      expect(await noOverflow(page)).toBe(true);
      if (shotDir) await page.screenshot({ path: `${shotDir}/admin-degraded-${viewport.name}.png` });
    });

    test("critical health and open incidents each trigger the banner", async ({ page }) => {
      await page.goto("/admin/layout-check/dashboard?health=critical&incidents=3");
      const banner = page.getByTestId("admin-alert-banner");
      await expect(banner).toHaveAttribute("data-status", "critical");
      await expect(banner.getByRole("link", { name: "Inspect Health" })).toBeVisible();
      await expect(banner.getByRole("link", { name: "View Incidents" })).toHaveAttribute("href", "/admin/incidents");
      expect(await contrast(banner)).toBeGreaterThanOrEqual(4.5);
      await page.goto("/admin/layout-check/dashboard?incidents=1");
      await expect(page.getByTestId("admin-alert-banner")).toContainText("1 unresolved codebase incident");
      await expect(page.getByTestId("incidents-card-count")).toHaveText("1 unresolved");
      expect(await noOverflow(page)).toBe(true);
    });

    test("newsletter workspace has a back link, composer, preview and exports", async ({ page }) => {
      await page.goto("/admin/layout-check/newsletter");
      const back = page.getByRole("link", { name: "← Back to Admin" });
      await expect(back).toHaveAttribute("href", "/admin");
      expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect(page.getByRole("heading", { name: "Newsletter & Email Outreach", level: 1 })).toBeVisible();
      await expect(page.getByRole("link", { name: /Export Excel/ })).toBeVisible();
      await expect(page.getByRole("link", { name: /Export Word/ })).toBeVisible();
      expect(await noOverflow(page)).toBe(true);
      if (shotDir) await page.screenshot({ path: `${shotDir}/admin-newsletter-${viewport.name}.png` });
    });
  });
}

test("anonymous visitors cannot reach the new admin sub-pages", async ({ page }) => {
  const failed: string[] = [];
  page.on("requestfailed", (request) => failed.push(`${request.url()} ${request.failure()?.errorText}`));
  for (const route of ["/admin/newsletter", "/admin/health", "/admin/analytics", "/admin/incidents", "/admin/media", "/admin/sections"]) {
    const response = await page.goto(route, { waitUntil: "networkidle" });
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Administration" })).toBeVisible();
  }
  expect(failed).toEqual([]);
});

test("admin navigation shows loading feedback while a transition is delayed", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/layout-check/dashboard");
  await page.route("**/admin/area/content**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("navigation", { name: "Administration" }).getByRole("link", { name: "Edit Website Pages & Stories" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Loading page" })).toBeVisible();
  await expect(page).toHaveURL(/\/admin$/);
});
