import { expect, test, type Page } from "@playwright/test";

const shotDir = process.env.BANNER_SHOT_DIR;
const viewports = [{ name: "desktop", width: 1440, height: 900 }, { name: "mobile", width: 390, height: 844 }, { name: "small", width: 360, height: 800 }];

async function submitWithoutEmail(page: Page) {
  await page.goto("/donate");
  const form = page.locator("form").filter({ has: page.locator("#custom-amount") });
  await form.locator("#custom-amount").fill("5000");
  await form.getByRole("button", { name: /Continue to secure payment/ }).click();
  return form;
}

for (const viewport of viewports) {
  test(`donate without an email shows the banner, countdown and focused field at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const form = await submitWithoutEmail(page);
    const banner = page.getByTestId("site-error-banner");
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("Email required");
    await expect(banner).toContainText("so we can send your donation receipt");
    await expect(page.locator("[role=alert][aria-live=assertive][aria-atomic=true]")).toContainText("Email required");
    const email = form.locator("#donor-email");
    await expect(email).toBeFocused();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByTestId("countdown-bar")).toBeVisible();
    await page.waitForTimeout(900); // let the slide-in and smooth scroll settle

    // Header and banner never hide the focused field, and nothing overflows horizontally.
    const bannerBox = (await banner.boundingBox())!;
    const emailBox = (await email.boundingBox())!;
    expect(emailBox.y).toBeGreaterThanOrEqual(bannerBox.y + bannerBox.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const header = await page.locator("header").first().boundingBox();
    expect(bannerBox.y).toBeGreaterThanOrEqual(header!.y + header!.height - 1);
    for (const target of [banner.getByRole("button", { name: "Dismiss error" }), banner.getByRole("button", { name: "Jump to field" })]) {
      const box = (await target.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    if (shotDir) await page.screenshot({ path: `${shotDir}/donate-missing-email-${viewport.name}.png` });
    expect(problems).toEqual([]);
  });
}

test("countdown pauses on hover, auto-dismisses after 8s and can be dismissed", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await submitWithoutEmail(page);
  const banner = page.getByTestId("site-error-banner");
  await expect(banner).toBeVisible();
  const bar = page.getByTestId("countdown-bar");
  await expect(bar).toHaveCSS("animation-duration", "8s");
  await banner.hover();
  await expect(bar).toHaveCSS("animation-play-state", "paused");
  await page.waitForTimeout(9000);
  await expect(banner).toBeVisible();
  await page.mouse.move(5, 500);
  await expect(bar).toHaveCSS("animation-play-state", "running");
  await expect(banner).toBeHidden({ timeout: 12_000 });

  await page.getByRole("button", { name: /Continue to secure payment/ }).click();
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Dismiss error" }).click();
  await expect(banner).toBeHidden();
});

test("contact form without required fields shows the banner instead of failing silently", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/contact");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByTestId("site-error-banner")).toContainText("Your name required");
  await expect(page.locator("#name")).toBeFocused();
});
