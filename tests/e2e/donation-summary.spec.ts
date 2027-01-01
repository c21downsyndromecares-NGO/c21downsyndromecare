import { expect, test } from "@playwright/test";

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`donation summary follows the entered amount at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/donate");
    const form = page.locator("form").first();
    const amount = form.locator("#custom-amount");
    const summary = form.locator('strong[aria-live="polite"]');

    await amount.fill("");
    await expect(summary).toHaveText("Enter an amount above");
    await amount.fill("5000");
    await expect(summary).toHaveText("₦5,000");
    await form.getByRole("button", { name: "Monthly", exact: true }).click();
    await expect(summary).toHaveText("₦5,000 / month");
    await form.getByRole("button", { name: "$ USD", exact: true }).click();
    await expect(summary).toHaveText("Enter an amount above");
    await amount.fill("25");
    await expect(summary).toHaveText("$25 / month");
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

test("mobile donation controls remain clear of the floating dock", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/donate");
  const overlaps = await page.evaluate(async () => {
    document.documentElement.style.scrollBehavior = "auto";
    const form = document.querySelector("form")!;
    const controls = [...form.querySelectorAll("button, input, label")];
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
