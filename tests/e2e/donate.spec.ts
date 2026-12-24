import { expect, test } from "@playwright/test";

test.describe("donate form", () => {
  test("explains international cards and offers card, Apple Pay and Google Pay", async ({ page }) => {
    await page.goto("/donate");
    await expect(page.getByText(/any international Visa, Mastercard or Verve card/)).toBeVisible();
    await expect(page.getByText(/issuing bank automatically calculates the exchange rate/)).toBeVisible();
    for (const name of ["Card (Any Country / Currency)", "Apple Pay", "Google Pay"]) await expect(page.getByRole("button", { name })).toBeEnabled();
  });

  test("monthly gifts are card-only and say so, and inputs survive switching frequency", async ({ page }) => {
    await page.goto("/donate");
    await page.getByLabel("Email for your receipt").fill("donor@example.org");
    await page.getByLabel("Amount", { exact: false }).first().fill("5000");
    await page.getByRole("button", { name: "Apple Pay" }).click();
    await expect(page.getByRole("button", { name: "Apple Pay" })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Monthly" }).click();
    await expect(page.getByRole("button", { name: "Apple Pay" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Google Pay" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Card (Any Country / Currency)" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(/Apple Pay and Google Pay are available for one-time donations/)).toBeVisible();
    await expect(page.getByLabel("Email for your receipt")).toHaveValue("donor@example.org");

    await page.getByRole("button", { name: "One-time" }).click();
    await expect(page.getByRole("button", { name: "Google Pay" })).toBeEnabled();
    await expect(page.getByText(/Apple Pay and Google Pay are available for one-time donations/)).toHaveCount(0);
  });
});

test.describe("callback, management and webhook endpoints", () => {
  test("callback never confirms from query params alone", async ({ page }) => {
    await page.goto("/donate/success");
    await expect(page.locator("main [role=alert]")).toContainText("Paystack return link");
    await page.goto(`/donate/success?reference=c21_${"a".repeat(32)}`);
    await expect(page.locator("main [role=alert]")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Donation confirmed" })).toHaveCount(0);
  });

  test("manage page rejects a missing or forged token", async ({ page }) => {
    await page.goto("/donate/manage?token=forged");
    await expect(page.locator("main [role=alert]")).toBeVisible();
  });

  test("webhook rejects missing and invalid signatures with 401", async ({ request }) => {
    const data = JSON.stringify({ event: "charge.success", data: {} });
    expect((await request.post("/api/webhooks/paystack", { data, headers: { "content-type": "application/json" } })).status()).toBe(401);
    expect((await request.post("/api/webhooks/paystack", { data, headers: { "content-type": "application/json", "x-paystack-signature": "0".repeat(128) } })).status()).toBe(401);
  });
});

test.describe("donate polish", () => {
  test("contribution summary mirrors the typed amount and explains invalid ones", async ({ page }) => {
    await page.goto("/donate");
    const amount = page.locator("#custom-amount");
    const summary = page.locator("strong[aria-live=polite]");
    await amount.fill("");
    await expect(summary).toHaveText("Select an amount");
    await amount.fill("2500");
    await expect(summary).toContainText("2,500");
    await expect(page.locator("#donation-amount-error")).toHaveCount(0);
    await amount.fill("50");
    await expect(summary).toContainText("50");
    await expect(summary).not.toHaveText("Select an amount");
    await expect(page.locator("#donation-amount-error")).toContainText("The minimum gift is");
  });

  test("anonymity checkbox stays small with wrapped text beside it at 390px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/donate");
    const label = page.locator("label", { hasText: "Keep my name anonymous" });
    const box = await label.locator("input").boundingBox();
    const text = await label.boundingBox();
    expect(box && box.width <= 24 && box.height <= 24).toBeTruthy();
    expect(text && text.x + text.width <= 390).toBeTruthy();
    expect(text && box && text.height > box.height).toBeTruthy();
  });

  test("floating controls clear the footer content at the bottom of the page on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/donate");
    await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
    await expect(async () => {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.mouse.wheel(0, 100000);
      await expect(page.getByRole("button", { name: "Back to top" })).toBeVisible({ timeout: 1000 });
    }).toPass();
    const dock = [await page.getByRole("button", { name: "Back to top" }).boundingBox(), await page.getByRole("button", { name: "Settings", exact: true }).boundingBox()];
    const content = await page.locator("footer").locator("a, button, span, p, input").evaluateAll((nodes) => nodes.map((node) => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }).filter((r) => r.width > 0 && r.height > 0));
    for (const control of dock) for (const item of content) {
      const overlaps = control!.x < item.x + item.width && control!.x + control!.width > item.x && control!.y < item.y + item.height && control!.y + control!.height > item.y;
      expect(overlaps, JSON.stringify({ control, item })).toBeFalsy();
    }
  });

  test("brand lockup uses the Care capitalisation in header and footer", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("header img[alt='Chromosome 21 Down Syndrome Care Foundation']").first()).toBeAttached();
    await expect(page.locator("footer img[alt='Chromosome 21 Down Syndrome Care Foundation']")).toBeAttached();
    expect(await page.locator("body").innerText()).not.toMatch(/Down Syndrome care\b/);
  });
});

test.describe("Turnstile widget", () => {
  test("renders, passes the token, and resets after a failed verification without losing inputs", async ({ page }) => {
    await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js*", (route) => route.fulfill({
      contentType: "text/javascript",
      body: `window.__ts = { renders: 0, resets: 0 };
window.turnstile = {
  render(el, o) { window.__ts.renders++; window.__ts.options = { sitekey: o.sitekey, action: o.action, theme: o.theme }; window.__cb = o.callback; el.dataset.rendered = "1"; setTimeout(() => o.callback("stub-token-" + window.__ts.renders), 0); return "w1"; },
  reset() { window.__ts.resets++; setTimeout(() => window.__cb("stub-token-reset"), 0); },
  remove() {},
};`,
    }));
    let body: Record<string, unknown> | undefined;
    await page.route("**/api/donations/initialize", async (route) => {
      body = route.request().postDataJSON();
      await route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: "The spam-protection check expired or failed. Complete it again and resubmit; your details are still here." }) });
    });
    await page.goto("/donate");
    test.skip(await page.getByText("Spam protection is not configured").count() > 0, "Build has no NEXT_PUBLIC_TURNSTILE_SITE_KEY");
    await expect(page.locator("[data-rendered='1']")).toHaveCount(1);
    const options = await page.evaluate(() => (window as unknown as { __ts: { options: { sitekey: string; action: string; theme: string } } }).__ts.options);
    expect(options.action).toBe("donate");
    expect(options.sitekey).toMatch(/^0x4/);

    await page.getByLabel("Email for your receipt").fill("donor@example.org");
    await page.locator("#custom-amount").fill("5000");
    const submit = page.getByRole("button", { name: "Continue to secure payment" });
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(page.locator("main [role=alert]")).toContainText("spam-protection check expired");
    expect(body?.turnstileToken).toBe("stub-token-1");
    await expect(page.getByLabel("Email for your receipt")).toHaveValue("donor@example.org");
    await expect(page.locator("#custom-amount")).toHaveValue("5000");
    expect(await page.evaluate(() => (window as unknown as { __ts: { resets: number } }).__ts.resets)).toBeGreaterThan(0);
  });
});
