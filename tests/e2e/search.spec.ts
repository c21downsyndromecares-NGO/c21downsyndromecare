import { expect, test, type Page } from "@playwright/test";

test("the articles link resolves to stories when no articles page exists", async ({ page }) => {
  const response = await page.goto("/articles");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/stories$/);
});

async function checkLayout(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`FAQ is in All and Pages with tab counts at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/search?q=faq");
    const main = page.locator("main");
    const tabs = main.getByRole("navigation", { name: "Filter search results" });
    await expect(tabs.getByRole("link", { name: "All (1)", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(tabs.getByRole("link", { name: "Pages (1)", exact: true })).toBeVisible();
    await expect(tabs.getByRole("link", { name: "FAQs (1)", exact: true })).toBeVisible();
    await expect(main.getByRole("link", { name: /Frequently Asked Questions/ })).toHaveAttribute("href", "/faq");
    await checkLayout(page);
    await page.screenshot({ path: testInfo.outputPath(`faq-all-${viewport.width}.png`), fullPage: true });
    await tabs.getByRole("link", { name: "Pages (1)", exact: true }).click();
    await expect(tabs.getByRole("link", { name: "Pages (1)", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(main.getByRole("link", { name: /Frequently Asked Questions/ })).toHaveAttribute("href", "/faq");
    await checkLayout(page);
    await page.goto("/search?q=faq&category=pages");
    await page.screenshot({ path: testInfo.outputPath(`faq-pages-${viewport.width}.png`), fullPage: true });
    await tabs.getByRole("link", { name: "FAQs (1)", exact: true }).click();
    await expect(main.getByRole("link", { name: /Frequently Asked Questions/ })).toHaveAttribute("href", "/faq");
  });

  test(`filtered empty state and result spacing at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/search?q=donate&category=faqs");
    const main = page.locator("main");
    await expect(main.getByText("No results in FAQs.")).toBeVisible();
    await expect(main.getByText(/or choose a suggested page below/)).toBeVisible();
    await expect(main.locator("section").getByRole("link", { name: "FAQs", exact: true })).toHaveAttribute("href", "/faq");
    await checkLayout(page);
    await page.screenshot({ path: testInfo.outputPath(`filtered-empty-${viewport.width}.png`), fullPage: true });
    await main.getByRole("link", { name: "All", exact: true }).last().click();
    const result = main.getByRole("link", { name: /Donate \/ Support Us/ }).first();
    await expect(result).toHaveAttribute("href", "/donate");
    expect(await result.evaluate((element) => getComputedStyle(element.parentElement!).paddingBottom)).toBe("96px");
    await checkLayout(page);
    await page.goto("/search?q=donate&category=all");
    await page.screenshot({ path: testInfo.outputPath(`search-results-${viewport.width}.png`), fullPage: true });
    await page.goto("/search?q=zzzxxyynotfound&category=all");
    await expect(main.getByText(/No results in/)).toHaveCount(0);
  });
}

test("core terms match in Pages and quick search", async ({ page }) => {
  for (const [query, href] of [["faq", "/faq"], ["faqs", "/faq"], ["questions", "/faq"], ["donate", "/donate"], ["volunteer", "/volunteer"], ["projects", "/programs"], ["articles", "/stories"], ["contact", "/contact"], ["about", "/about"]]) {
    await page.goto(`/search?q=${query}&category=pages`);
    await expect(page.locator("main .grid.pb-24").locator(`a[href="${href}"]`).first(), query).toBeVisible();
    await page.getByRole("button", { name: "Search this site" }).click();
    const dialog = page.getByRole("dialog", { name: "Search & quick navigation" });
    await dialog.getByLabel("Search this site").fill(query);
    await expect(dialog.locator(`a[href="${href}"]`).first(), query).toBeVisible();
    await page.keyboard.press("Escape");
  }
});

for (const viewport of [{ width: 360, height: 800 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`quick search and search page at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const trigger = page.getByRole("button", { name: "Search this site" });
    const box = await trigger.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Search & quick navigation" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Donate", exact: true })).toBeVisible();
    await checkLayout(page);
    if (viewport.width !== 360) await page.screenshot({ path: testInfo.outputPath(`quick-links-${viewport.width}.png`) });
    const input = dialog.getByLabel("Search this site");
    await expect(input).toBeFocused();
    await input.fill("donate");
    const donate = dialog.getByRole("link", { name: /Donate \/ Support Us/ }).first();
    await expect(donate).toHaveAttribute("href", "/donate");
    await expect(dialog.getByText(/result.* on search/)).toBeVisible();
    const contrast = await donate.evaluate((element) => {
      const badge = element.querySelector("span")!;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d")!;
      const luminance = (color: string) => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
        const linear = [r, g, b].map((channel) => { const value = channel / 255; return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4; });
        return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
      };
      const ratio = (foreground: string, background: string) => {
        const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
        return (values[0] + 0.05) / (values[1] + 0.05);
      };
      const cardStyle = getComputedStyle(element);
      const badgeStyle = getComputedStyle(badge);
      return Math.min(ratio(cardStyle.color, cardStyle.backgroundColor), ratio(badgeStyle.color, badgeStyle.backgroundColor));
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
    await checkLayout(page);
    if (viewport.width !== 360) await page.screenshot({ path: testInfo.outputPath(`quick-donate-${viewport.width}.png`) });
    await input.press("ArrowUp");
    await expect(dialog.getByRole("link", { name: /View all/ })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(donate).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await page.keyboard.press("/");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+k");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Search this site").fill("donate");
    await expect(dialog.getByRole("link", { name: /Donate \/ Support Us/ }).first()).toBeVisible();
    await dialog.getByLabel("Search this site").fill("zzzxxyynotfound");
    await expect(dialog.getByRole("link", { name: "FAQs", exact: true })).toHaveAttribute("href", "/faq");
    await dialog.getByLabel("Search this site").fill("donate");
    await expect(dialog.getByRole("link", { name: /Donate \/ Support Us/ }).first()).toBeVisible();
    await dialog.getByLabel("Search this site").press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/donate$/);
    await page.goto("/search?q=donate");
    const first = page.locator("main").getByRole("link", { name: /Donate \/ Support Us/ }).first();
    await expect(first).toHaveAttribute("href", "/donate");
    const resultBox = await first.boundingBox();
    expect(resultBox?.height).toBeGreaterThanOrEqual(44);
    await checkLayout(page);
    if (viewport.width !== 360) await page.screenshot({ path: testInfo.outputPath(`search-donate-${viewport.width}.png`), fullPage: true });
    await page.goto("/search?q=faq");
    const faq = page.locator("main").getByRole("link", { name: /Frequently Asked Questions/ }).first();
    await expect(faq).toHaveAttribute("href", "/faq");
    await checkLayout(page);
    if (viewport.width !== 360) await page.screenshot({ path: testInfo.outputPath(`search-faq-${viewport.width}.png`), fullPage: true });
    await page.goto("/search?q=zzzxxyynotfound");
    await expect(page.locator("main section").getByRole("link", { name: "FAQs", exact: true })).toHaveAttribute("href", "/faq");
  });
}

for (const width of [320, 360, 390, 768, 900, 901, 920, 1024, 1280, 1440]) {
  test(`header Donate button is unclipped at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const donate = page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Donate", exact: true });
    const bounds = await donate.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(bounds!.width).toBeGreaterThanOrEqual(44);
    expect(bounds!.height).toBeGreaterThanOrEqual(44);
    await checkLayout(page);
    const navigationBoxes = await page.getByRole("navigation", { name: "Main navigation" }).locator("a, button").evaluateAll((elements) => elements.filter((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    }).map((el) => {
      const rect = el.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
    }));
    for (let i = 0; i < navigationBoxes.length; i++) {
      for (let j = i + 1; j < navigationBoxes.length; j++) {
        const a = navigationBoxes[i], b = navigationBoxes[j];
        expect(Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1).toBe(false);
      }

    }

    if (width === 390 || width === 1440) await page.screenshot({ path: testInfo.outputPath(`header-${width}.png`) });
  });
}

for (const width of [390, 901, 1024]) {
  test(`header remains usable at ${width}px with larger text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "125%", exact: true }).click();
    await page.keyboard.press("Escape");
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    const bounds = await nav.getByRole("link", { name: "Donate", exact: true }).boundingBox();
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    await checkLayout(page);
    const boxes = await nav.locator("a, button").evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height).map((r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom })));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      expect(Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1).toBe(false);
    }
  });
}
