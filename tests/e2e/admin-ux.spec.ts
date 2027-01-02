import { expect, test, type Page } from "@playwright/test";

// Uses the static /admin/layout-check fixture (E2E_ADMIN_FIXTURE=1); no sign-in needed. Screenshots go to test-results/admin-ux/.
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 800 }] as const;

test("private responsive preview keeps both viewports stable through switches and edits", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/admin/layout-check?view=preview");
  const story = page.locator("#section-story");
  const body = story.getByLabel("Text");
  await body.fill("Unsaved responsive preview marker");
  const settings = page.locator('button[aria-label="Settings"]');
  await expect(settings).toBeHidden();
  await story.getByRole("button", { name: "Save draft" }).scrollIntoViewIfNeeded();
  await expect(settings).toBeHidden();
  await expect(page.locator('button[aria-label="Back to top"]')).toBeHidden();
  await story.getByRole("button", { name: "Preview", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: /Preview —/ });
  const desktopFrame = dialog.locator('iframe[title="desktop draft page preview"]');
  await expect(desktopFrame).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Publish", exact: true })).toBeDisabled();
  const desktopPreview = page.frameLocator('iframe[title="desktop draft page preview"]');
  await expect(desktopPreview.getByRole("status")).toContainText("Draft Preview — Not Published");
  await expect(dialog.getByText("Live sync on")).toBeVisible();
  await expect(desktopPreview.getByText("Unsaved responsive preview marker")).toBeVisible();
  expect(await desktopPreview.locator("body").evaluate((element) => element.ownerDocument.documentElement.clientWidth)).toBe(1440);
  await desktopPreview.locator("body").evaluate((element) => { element.dataset.previewInstance = "desktop-original"; });
  const desktopBox = (await desktopFrame.boundingBox())!;
  expect(desktopBox.width).toBeGreaterThan(200);
  expect(desktopBox.height).toBeGreaterThan(100);
  await page.screenshot({ path: "test-results/admin-page-preview-desktop.png" });

  await page.setViewportSize({ width: 390, height: 844 });
  await dialog.getByRole("button", { name: "Mobile 390 × 844" }).click();
  const mobileFrame = dialog.locator('iframe[title="mobile draft page preview"]');
  await expect(mobileFrame).toBeVisible();
  const mobilePreview = page.frameLocator('iframe[title="mobile draft page preview"]');
  await expect(mobilePreview.getByText("Unsaved responsive preview marker")).toBeVisible();
  expect(await mobilePreview.locator("body").evaluate((element) => element.ownerDocument.documentElement.clientWidth)).toBe(390);
  await mobilePreview.locator("body").evaluate((element) => { element.dataset.previewInstance = "mobile-original"; });
  const mobileBox = (await mobileFrame.boundingBox())!;
  const bannerBox = (await mobilePreview.getByRole("status").boundingBox())!;
  const dialogBox = (await dialog.boundingBox())!;
  expect(mobileBox.x).toBeGreaterThanOrEqual(dialogBox.x);
  expect(mobileBox.x + mobileBox.width).toBeLessThanOrEqual(dialogBox.x + dialogBox.width);
  expect(bannerBox.x).toBeGreaterThanOrEqual(mobileBox.x - 0.5);
  expect(bannerBox.x + bannerBox.width).toBeLessThanOrEqual(mobileBox.x + mobileBox.width + 0.5);
  expect(await mobilePreview.locator("html").evaluate((el) => el.scrollWidth)).toBe(390);
  await expect(settings).toBeHidden();
  await expect(page.locator('button[aria-label="Back to top"]')).toBeHidden();
  for (const name of ["Back to Edit", "Publish"]) {
    const button = dialog.getByRole("button", { name, exact: true });
    await button.scrollIntoViewIfNeeded();
    const box = (await button.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
  }
  await page.screenshot({ path: "test-results/admin-page-preview-mobile.png" });

  await body.fill("Live sync preview marker");
  await expect(mobilePreview.getByText("Live sync preview marker")).toBeVisible();
  await page.waitForTimeout(350);
  await expect(mobilePreview.getByText("Live sync preview marker")).toBeVisible();
  await expect(mobilePreview.getByText("Unsaved responsive preview marker")).toHaveCount(0);
  await expect(mobilePreview.locator("body")).toHaveAttribute("data-preview-instance", "mobile-original");
  await dialog.getByRole("button", { name: "Desktop 1440 × 900" }).click();
  await expect(desktopPreview.getByText("Live sync preview marker")).toBeVisible();
  await expect(desktopPreview.locator("body")).toHaveAttribute("data-preview-instance", "desktop-original");
  await expect(desktopFrame).toBeVisible();
  expect((await desktopFrame.boundingBox())!.width).toBeGreaterThan(100);
  await dialog.getByRole("button", { name: "Mobile 390 × 844" }).click();
  await expect(mobilePreview.getByText("Live sync preview marker")).toBeVisible();
  await expect(mobilePreview.locator("body")).toHaveAttribute("data-preview-instance", "mobile-original");
  await dialog.getByRole("button", { name: "Back to Edit" }).click();
  await page.goto("/admin/layout-check?view=home");
  await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
  await page.goto("/about");
  await expect(page.locator("main")).not.toContainText("Live sync preview marker");
});

test("unauthenticated visitors cannot open an admin draft preview route", async ({ page }) => {
  await page.goto("/admin/preview/pages/unpublished-draft");
  await expect(page).toHaveURL(/\/admin(?:\?.*)?$/);
  await expect(page.locator("body")).not.toContainText("unpublished-draft");
});

test("mobile selectors and empty draft previews remain clear and editable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/layout-check?view=sections");
  await expect(page.getByLabel("Page", { exact: true })).toBeVisible();
  const section = page.getByLabel("Section", { exact: true });
  await expect(section).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Parts of this page" })).toBeHidden();
  const gallery = page.locator("#section-gallery");
  await gallery.getByRole("button", { name: "Preview", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: /Preview —/ });
  await expect(dialog.getByText("Save a draft first to enable publishing.")).toBeVisible();
  await expect(dialog.getByText(/Community gallery has no displayable content/)).toBeVisible();
  const frame = page.frameLocator('iframe[title="desktop draft page preview"]');
  await expect(frame.getByText("No published page sections or edited sections have content to preview.")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Back to Edit" }).click();
  await gallery.getByRole("button", { name: "+ Add image" }).click();
  await gallery.getByLabel("Caption").fill("Gallery draft caption");
  await gallery.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(dialog.getByText(/Community gallery has no displayable content/)).toHaveCount(0);
  await expect(frame.getByText("Gallery draft caption")).toBeVisible();
  await dialog.getByRole("button", { name: "Back to Edit" }).click();
  await section.selectOption("faq");
  const faq = page.locator("#section-faq");
  await faq.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(dialog.getByText(/Home FAQs has no displayable content/)).toBeVisible();
  await dialog.getByRole("button", { name: "Back to Edit" }).click();
  await faq.getByRole("button", { name: "+ Add question" }).click();
  await faq.getByLabel("Question", { exact: true }).fill("Fixture question?");
  await faq.getByLabel("Answer", { exact: true }).fill("Fixture answer.");
  await faq.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(dialog.getByText(/Home FAQs has no displayable content/)).toHaveCount(0);
  await expect(frame.getByText("Fixture question?")).toBeVisible();
  await dialog.getByRole("button", { name: "Mobile 390 × 844" }).click();
  const mobile = page.frameLocator('iframe[title="mobile draft page preview"]');
  await expect(mobile.getByText("Fixture question?")).toBeVisible();
  const buttons = dialog.getByRole("button", { name: /Back to Edit|Publish/ });
  for (const button of await buttons.all()) {
    await button.scrollIntoViewIfNeeded();
    const box = (await button.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
  }
});

test("closing preview restores the editor scroll position and last field focus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/layout-check?view=preview");
  const story = page.locator("#section-story");
  const field = story.getByLabel("Text");
  await field.fill("Remember this field");
  await story.getByRole("button", { name: "Preview", exact: true }).scrollIntoViewIfNeeded();
  const scrollY = await page.evaluate(() => window.scrollY);
  await story.getByRole("button", { name: "Preview", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: /Preview —/ });
  await dialog.getByRole("button", { name: "Mobile 390 × 844" }).click();
  await dialog.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await dialog.getByRole("button", { name: "Back to Edit" }).click();
  await expect(field).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(scrollY, 0);
});

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

for (const viewport of viewports) {
  test.describe(`admin simplification ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });
    test.skip(Boolean(process.env.E2E_BASE_URL) && !process.env.E2E_ADMIN_FIXTURE, "External server without E2E_ADMIN_FIXTURE=1");

    test("dashboard is task-first", async ({ page }) => {
      await page.goto("/admin/layout-check?view=home");
      await expect(page.getByRole("heading", { name: "Everyday jobs" })).toBeVisible();
      for (const name of ["Edit the Home page", "Add an event", "Upload a photo"]) await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
      await noOverflow(page);
      await page.screenshot({ path: `test-results/admin-ux/dashboard-${viewport.width}x${viewport.height}.png`, fullPage: true });
    });

    test("section editor shows status, photo picker and action bar clear of the floating buttons", async ({ page }) => {
      await page.goto("/admin/layout-check");
      await expect(page.getByRole("link", { name: "← Back to Admin" })).toBeVisible();
      const status = page.getByTestId("section-status");
      await expect(status.filter({ hasText: "Live on website" })).toHaveCount(1);
      await expect(status.filter({ hasText: "Unpublished changes" })).toHaveCount(1);
      await expect(page.getByRole("link", { name: "View live page ↗" }).first()).toBeVisible();
      const preview = page.getByTestId("photo-preview");
      await expect(preview).toBeVisible();
      await expect(preview.locator("img")).toHaveJSProperty("complete", true);
      await expect(page.getByLabel("Describe this photo for visitors who use screen readers").first()).toBeVisible();
      await expect(page.getByLabel("Photo", { exact: true })).toBeVisible();

      const bars = page.getByRole("group", { name: /actions$/ });
      for (const bar of await bars.all()) {
        await bar.scrollIntoViewIfNeeded();
        for (const button of await bar.getByRole("button").all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      }
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const settings = page.getByRole("button", { name: "Settings" });
      if (await settings.isVisible()) {
        const dock = (await settings.boundingBox())!;
        const lastCard = (await page.locator("article").last().boundingBox())!;
        expect(lastCard.y + lastCard.height, "last card ends above the floating buttons").toBeLessThanOrEqual(dock.y);
      }
      await noOverflow(page);
      await page.screenshot({ path: `test-results/admin-ux/editor-${viewport.width}x${viewport.height}.png`, fullPage: true });
      await page.getByTestId("photo-preview").evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: `test-results/admin-ux/editor-card-${viewport.width}x${viewport.height}.png` });
    });
  });
}
