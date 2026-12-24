import { expect, test } from "@playwright/test";

test.skip(Boolean(process.env.E2E_BASE_URL) && !process.env.E2E_ADMIN_FIXTURE, "External server without E2E_ADMIN_FIXTURE=1");

test("admin search form keeps its Search button clear of the floating settings gear at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/layout-check");
  const search = page.getByRole("search");
  const button = search.getByRole("button", { name: "Search" });
  const gear = page.getByRole("button", { name: "Settings", exact: true });
  await expect(gear).toBeVisible();
  // Put the form at the very bottom of the viewport, where the fixed dock sits.
  await search.evaluate((node) => { node.scrollIntoView({ block: "end" }); window.scrollBy(0, 400); });
  const [b, g] = [await button.boundingBox(), await gear.boundingBox()];
  expect(b && g).toBeTruthy();
  const overlaps = b!.x < g!.x + g!.width && b!.x + b!.width > g!.x && b!.y < g!.y + g!.height && b!.y + b!.height > g!.y;
  expect(overlaps, JSON.stringify({ b, g })).toBeFalsy();
  expect(b!.x + b!.width).toBeLessThanOrEqual(g!.x);
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroll).toBeLessThanOrEqual(0);
});

test("admin readiness banner separates groups and shows green checks and red crosses at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/layout-check");
  const banner = page.getByTestId("ledger-readiness");
  await expect(banner.getByTestId("env-group-required")).toBeVisible();
  const ok = banner.locator('[data-mark="ok"]').first();
  await expect(ok).toHaveClass(/bg-green-600/);
  await expect(banner.locator('[data-mark="bad"]').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await banner.screenshot({ path: "/tmp/banner390.png" });
});

test("appreciation card shows monthly details, verified badge and both CTAs", async ({ page }) => {
  await page.goto("/admin/layout-check");
  const card = page.getByTestId("donation-appreciation");
  await expect(card).toContainText("$25 USD");
  await expect(card).toContainText("Monthly recurring subscription");
  await expect(card.getByTestId("verified-badge")).toContainText("Verified");
  await expect(card.getByRole("link", { name: "Return Home" })).toHaveAttribute("href", "/");
  await expect(card.getByRole("link", { name: "Donate Again" })).toHaveAttribute("href", "/donate");
  await expect(card.getByRole("link", { name: "your subscription page" })).toHaveAttribute("href", /\/donate\/manage\?token=/);
});
