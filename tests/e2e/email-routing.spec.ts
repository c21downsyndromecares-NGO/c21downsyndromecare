import { expect, test } from "@playwright/test";

for (const viewport of [{ width: 360, height: 800 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`public contact and sender labels at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/contact");
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);
    const contact = page.locator("main").getByRole("link", { name: "contact@c21downsyndromecare.org", exact: true });
    await expect(contact).toHaveAttribute("href", "mailto:contact@c21downsyndromecare.org");
    const contactBox = await contact.boundingBox();
    expect(contactBox?.height).toBeGreaterThanOrEqual(44);
    expect(contactBox?.width).toBeGreaterThanOrEqual(44);
    await contact.focus();
    expect(await contact.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe("none");
    const footerContact = page.locator("footer").getByRole("link", { name: "contact@c21downsyndromecare.org", exact: true });
    await expect(footerContact).toHaveAttribute("href", "mailto:contact@c21downsyndromecare.org");
    const footerBox = await footerContact.boundingBox();
    expect(footerBox?.height).toBeGreaterThanOrEqual(44);
    expect(footerBox?.width).toBeGreaterThanOrEqual(44);
    await footerContact.focus();
    expect(await footerContact.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe("none");
    const contrastRatio = (element: Element) => {
      const toLuminance = (color: string) => {
        const values = color.match(/\d+/g)?.slice(0, 3).map(Number) ?? [0, 0, 0];
        const linear = values.map((value) => { const channel = value / 255; return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4; });
        return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
      };
      const style = getComputedStyle(element);
      let backgroundElement: Element | null = element;
      let backgroundColor = "rgba(0, 0, 0, 0)";
      while (backgroundElement && Number(getComputedStyle(backgroundElement).backgroundColor.match(/[\d.]+\)$/)?.[0]?.slice(0, -1) ?? "0") === 0) {
        backgroundElement = backgroundElement.parentElement;
      }
      if (backgroundElement) backgroundColor = getComputedStyle(backgroundElement).backgroundColor;
      const [foreground, background] = [toLuminance(style.color), toLuminance(backgroundColor)].sort((a, b) => b - a);
      return (foreground + 0.05) / (background + 0.05);
    };
    expect(await contact.evaluate(contrastRatio)).toBeGreaterThanOrEqual(4.5);
    expect(await footerContact.evaluate(contrastRatio)).toBeGreaterThanOrEqual(4.5);
    if (viewport.width === 390 || viewport.width === 1440) {
      await page.screenshot({ path: testInfo.outputPath(`contact-email-${viewport.width}.png`), fullPage: true });
    }
    await page.goto("/admin/layout-check/newsletter");
    const sender = page.getByTestId("outreach-sender");
    const preview = page.frameLocator('[data-testid="email-preview"]');
    await expect(preview.locator(".email-brand-header")).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(preview.locator(".email-brand-wordmark")).toHaveCSS("color", "rgb(31, 41, 55)");
    await page.getByRole("group", { name: "Preview theme" }).getByRole("button", { name: "Dark" }).click();
    await expect(preview.locator(".email-brand-header")).toHaveCSS("background-color", "rgb(27, 42, 56)");
    await expect(preview.locator(".email-brand-wordmark")).toHaveCSS("color", "rgb(59, 130, 246)");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.getByRole("button", { name: "Settings", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Back to top" })).toHaveCount(0);
    expect(await overflow()).toBeLessThanOrEqual(0);
    await expect(sender).toContainText("newsletter@c21downsyndromecare.org");
    await page.screenshot({ path: testInfo.outputPath(`newsletter-sender-bulk-${viewport.width}.png`), fullPage: true });
    await page.getByRole("radio", { name: "Single or multiple emails" }).check();
    await expect(sender).toContainText("newsletter@c21downsyndromecare.org");
    await page.screenshot({ path: testInfo.outputPath(`newsletter-sender-single-${viewport.width}.png`), fullPage: true });
    await page.getByRole("radio", { name: /All Active Subscribers/ }).check();
    await expect(sender).toContainText("newsletter@c21downsyndromecare.org");
    expect(await overflow()).toBeLessThanOrEqual(0);
  });
}
