import { expect, test, type Page } from "@playwright/test";

test.skip(Boolean(process.env.E2E_BASE_URL) && !process.env.E2E_ADMIN_FIXTURE, "External server without E2E_ADMIN_FIXTURE=1");

const shotDir = process.env.HEALTH_SHOT_DIR;
const viewports = [{ name: "desktop", width: 1440, height: 900 }, { name: "mobile", width: 390, height: 844 }];

async function cumulativeShift(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((list) => { for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!entry.hadRecentInput) w.__cls += entry.value; }).observe({ type: "layout-shift", buffered: false });
  });
  return () => page.evaluate(() => (window as unknown as { __cls: number }).__cls);
}

for (const viewport of viewports) {
  for (const state of ["healthy", "degraded", "critical"] as const) {
    test(`sitewide health ${state} at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      const problems: string[] = [];
      page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
      page.on("pageerror", (error) => problems.push(error.message));
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(`/admin/layout-check?health=${state}`);
      const panel = page.getByTestId("sitewide-health");
      const banner = panel.getByTestId("health-banner");
      await expect(banner).toHaveAttribute("data-status", state);
      await expect(panel).toContainText("Auto-refresh: 60s");
      await expect(panel).toContainText(/Last checked/);
      if (state === "healthy") await expect(panel.getByTestId("status-healthy")).toHaveCount(7);
      else {
        await expect(banner).toContainText(state === "critical" ? "Critical" : "Degraded");
        await expect(panel.getByTestId(`status-${state === "critical" ? "critical" : "degraded"}`).first()).toContainText(state === "critical" ? "Action Required" : "Degraded");
      }
      await expect(panel.locator("[aria-live=polite]")).toHaveCount(1);
      const button = panel.getByRole("button", { name: /Refresh now/ });
      const box = (await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const shift = await cumulativeShift(page);
      const before = await panel.boundingBox();
      await button.click();
      await expect(button).toHaveAttribute("aria-busy", "false");
      expect(await shift()).toBe(0);
      expect((await panel.boundingBox())!.height).toBe(before!.height);
      if (shotDir) await panel.screenshot({ path: `${shotDir}/sitewide-health-${state}-${viewport.name}.png` });
      expect(problems).toEqual([]);
    });
  }
}

test("sitewide health polls every 60s only while visible and refreshes when the tab returns", async ({ page }) => {
  let requests = 0;
  await page.clock.install();
  await page.route("**/admin/layout-check/health*", (route) => { requests += 1; return route.continue(); });
  await page.goto("/admin/layout-check");
  await expect(page.getByTestId("health-banner")).toBeVisible();
  const settled = requests;
  await page.clock.runFor(60_500);
  await expect.poll(() => requests).toBe(settled + 1);
  const setVisibility = (value: string) => page.evaluate((state) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    document.dispatchEvent(new Event("visibilitychange"));
  }, value);
  await setVisibility("hidden");
  await page.clock.runFor(180_000);
  expect(requests).toBe(settled + 1);
  await setVisibility("visible");
  await expect.poll(() => requests).toBe(settled + 2);
});

test("sitewide health endpoint is not available to anonymous callers", async ({ request }) => {
  const response = await request.get("/api/admin/health");
  expect(response.status()).toBe(401);
  expect(await response.json()).toEqual({ error: "Authentication required." });
});
