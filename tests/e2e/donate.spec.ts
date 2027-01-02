import { expect, test } from "@playwright/test";

test("monthly giving is disabled with an accessible explanation when no plan is configured", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("c21-donation-draft", JSON.stringify({ frequency: "monthly", currency: "NGN", customAmount: "5000" })));
  await page.goto("/donate");
  await page.locator("#custom-amount").fill("5000");
  const monthly = page.getByRole("button", { name: "Monthly", exact: true });
  await expect(monthly).toBeDisabled();
  await expect(monthly).toHaveAccessibleDescription(/Monthly giving is unavailable/);
  await expect(page.getByRole("button", { name: "One-time", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#recurring-unavailable")).toHaveAttribute("role", "status");
});

const walletURL = `http://127.0.0.1:${process.env.E2E_WALLET_PORT ?? 3101}`;

test.describe("donate form (default config)", () => {
  test("shows card and other payment options and disables unconfigured monthly gifts", async ({ page }) => {
    await page.goto("/donate");
    await expect(page.getByRole("button", { name: "Card", exact: true })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Other payment options" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Apple Pay" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Monthly" })).toBeDisabled();
    await expect(page.getByText(/Monthly gifts require a card/)).toBeVisible();
  });

  test("only configured currencies are offered, with the any-country sentence", async ({ page }) => {
    await page.goto("/donate");
    await expect(page.getByRole("button", { name: "₦ Naira" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "$ USD", exact: true })).toBeEnabled();
    await expect(page.getByRole("button", { name: /Pound|Euro/ })).toHaveCount(0);
    await expect(page.getByLabel("Amount (₦)")).toBeVisible();
    await expect(page.getByText(/Donations from outside Nigeria are processed in USD/)).toBeVisible();
  });
});

test.describe("donate form (restricted channels, USD and recurring flag enabled without plans)", () => {
  test.use({ baseURL: walletURL });

  test("labels the card option Card with network icons", async ({ page }) => {
    await page.goto("/donate");
    const card = page.getByRole("button", { name: "Card", exact: true });
    await expect(card).toBeEnabled();
    for (const icon of ["visa", "mastercard", "verve"]) await expect(card.locator(`svg[data-icon="${icon}"][aria-hidden="true"]`)).toHaveCount(1);
  });

  test("keeps inputs and the one-time selection when no monthly plan exists", async ({ page }) => {
    await page.goto("/donate");
    await expect(page.getByRole("button", { name: "Apple Pay" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Google Pay" })).toHaveCount(0);
    await page.getByLabel("Email for your receipt").fill("donor@example.org");
    await page.getByLabel("Amount", { exact: false }).first().fill("5000");
    await page.getByRole("button", { name: "Other payment options" }).click();
    await expect(page.getByRole("button", { name: "Other payment options" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Monthly" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "One-time" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Email for your receipt")).toHaveValue("donor@example.org");
    await expect(page.getByLabel("Amount", { exact: false }).first()).toHaveValue("5000");
  });

  test("naira and USD are offered and amount follows the selected currency", async ({ page }) => {
    await page.goto("/donate");
    await expect(page.getByRole("button", { name: /Pound|Euro/ })).toHaveCount(0);
    await expect(page.getByText(/Donations from outside Nigeria are processed in USD/)).toBeVisible();
    await expect(page.getByLabel("Amount (₦)")).toBeVisible();
    await page.getByRole("button", { name: "$ USD", exact: true }).click();
    await expect(page.getByLabel("Amount ($)")).toBeVisible();
    await expect(page.getByRole("button", { name: "Monthly" })).toBeDisabled();
    await page.getByRole("button", { name: "₦ Naira" }).click();
    await expect(page.getByLabel("Amount (₦)")).toBeVisible();
    await expect(page.getByRole("button", { name: "Card", exact: true })).toHaveAttribute("aria-pressed", "true");
  });

  test("payment methods fit at 390px without overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/donate");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test("callback page: missing or invalid reference shows a safe status and a way back", async ({ page }) => {
  for (const url of ["/donate/callback", "/donate/callback?reference=nope"]) {
    await page.goto(url);
    await expect(page.locator("main [role=status]")).toContainText("Paystack return link");
    await expect(page.getByTestId("donation-appreciation")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Return to the donation form" })).toHaveAttribute("href", "/donate");
    await expect(page.getByRole("link", { name: "Return Home" })).toHaveAttribute("href", "/");
  }
});

test("legacy /donate/success redirects to the callback page", async ({ page }) => {
  await page.goto("/donate/success?reference=nope");
  await expect(page).toHaveURL(/\/donate\/callback\?reference=nope/);
});

test("callback page: trxref fallback is read and unverifiable references never show an appreciation card", async ({ page }) => {
  for (const url of ["/donate/callback?trxref=nope", "/donate/callback?reference=&trxref=nope", "/donate/callback?reference=nope&reference=again", `/donate/callback?trxref=c21_${"a".repeat(32)}`]) {
    await page.goto(url);
    await expect(page.locator("main [role=status]")).toBeVisible();
    await expect(page.getByTestId("donation-appreciation")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Return to the donation form" })).toHaveAttribute("href", "/donate");
  }
});
