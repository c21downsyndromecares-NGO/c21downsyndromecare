import { expect, test } from "@playwright/test";

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`donation summary follows the entered amount at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/donate");
    const form = page.locator("form").first();
    const amount = form.locator("#custom-amount");
    const summary = form.locator('strong[aria-live="polite"]');

    await amount.fill("");
    const contrast = await form.evaluate((element) => {
      const channels = (color: string) => {
        const values = color.match(/[\d.]+/g)!.slice(0, 3).map(Number);
        return color.startsWith("color(srgb ") ? values : values.map((value) => value / 255);
      };
      const luminance = (color: string) => channels(color)
        .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
        .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
      return [...element.querySelectorAll('button[aria-pressed="true"], button[type="submit"]')].map((button) => {
        const style = getComputedStyle(button);
        const values = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => b - a);
        return (values[0] + 0.05) / (values[1] + 0.05);
      });
    });
    expect(Math.min(...contrast)).toBeGreaterThanOrEqual(4.5);
    await expect(summary).toHaveText("Enter an amount above");
    await amount.fill("5000");
    await expect(summary).toHaveText("₦5,000");
    await expect(form.getByRole("button", { name: "Monthly", exact: true })).toBeDisabled();
    await expect(summary).toHaveText("₦5,000");
    await form.getByRole("button", { name: "$ USD", exact: true }).click();
    await expect(summary).toHaveText("Enter an amount above");
    await amount.fill("25");
    await expect(summary).toHaveText("$25");
    await amount.fill("0");
    await expect(summary).toHaveText("Enter an amount above");
    await expect(amount).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#donation-amount-error")).toHaveText("The minimum gift is $2.");
    await amount.fill("-1");
    await expect(summary).toHaveText("Enter an amount above");
    await expect(page.locator("#donation-amount-error")).toHaveText("The minimum gift is $2.");
    await amount.fill("25.5");
    await expect(page.locator("#donation-amount-error")).toHaveText("Enter a whole amount without decimals.");
    await amount.fill("25");
    await expect(amount).toHaveAttribute("aria-invalid", "false");
    await expect(page.locator("#donation-amount-error")).toHaveCount(0);
  });
}

for (const width of [360, 390, 1440]) {
  test(`currency buttons and summary rows do not collide at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/donate");
    const form = page.locator("form").first();
    for (const name of ["₦ Naira", "$ USD"]) {
      const box = await form.getByRole("button", { name, exact: true }).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
    }
    const summary = form.getByTestId("donation-summary");
    const expectStacked = async () => {
      const { labelBottom, valueTop } = await summary.evaluate((element) => ({
        labelBottom: element.querySelector("span")!.getBoundingClientRect().bottom,
        valueTop: element.querySelector("strong")!.getBoundingClientRect().top,
      }));
      expect(valueTop).toBeGreaterThanOrEqual(labelBottom);
      expect(await summary.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    };
    await expectStacked();
    await expect(form.getByRole("button", { name: "Monthly", exact: true })).toBeDisabled();
    await form.locator("#custom-amount").fill("1500000");
    await expect(summary.locator("strong")).toHaveText("₦1,500,000");
    await expectStacked();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test("scrolled mobile header is opaque and does not cover focused fields", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/donate");
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; window.scrollTo(0, 600); });
  const header = page.locator("header").first();
  expect(await header.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe("rgb(255, 255, 255)");
  expect(await header.evaluate((element) => element.contains(document.elementFromPoint(195, element.getBoundingClientRect().bottom - 4)))).toBe(true);
  await page.locator("#donor-email").evaluate((element) => { window.scrollTo(0, document.documentElement.scrollHeight); element.focus(); });
  const headerBox = (await header.boundingBox())!;
  expect((await page.locator("#donor-email").boundingBox())!.y).toBeGreaterThanOrEqual(headerBox.y + headerBox.height);
});

test("mobile donation form and footer remain clear of the floating dock", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/donate");
  const overlaps = await page.evaluate(async () => {
    document.documentElement.style.scrollBehavior = "auto";
    const form = document.querySelector("form")!;
    const controls = [...form.querySelectorAll("button, input, label"), ...document.querySelectorAll("footer p, footer h2, footer a, footer button, footer input, footer label, footer span")];
    const found = new Set<string>();
    for (let y = 0; y <= document.documentElement.scrollHeight - innerHeight; y += 40) {
      window.scrollTo(0, y);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      for (const dock of document.querySelectorAll('[aria-label="Settings"], [aria-label="Back to top"]')) {
        const a = dock.getBoundingClientRect();
        for (const control of controls) {
          const b = control.getBoundingClientRect();
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) {
            found.add(control.textContent?.trim() || control.id || control.tagName);
          }
        }
      }
    }
    return [...found];
  });
  expect(overlaps).toEqual([]);
});
