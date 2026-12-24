import { expect, test } from "@playwright/test";

const walletURL = `http://127.0.0.1:${process.env.E2E_WALLET_PORT ?? 3101}`;

test.describe("donate form (default config)", () => {
  test("shows the Paystack checkout methods copy, no method picker, no monthly, and no USD note", async ({ page }) => {
    await page.goto("/donate");
    await expect(page.getByTestId("checkout-methods")).toContainText("bank transfer, USSD, bank, OPay, Zap or card");
    await expect(page.getByRole("button", { name: "Card", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Apple Pay" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Bank, transfer or USSD/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Monthly" })).toHaveCount(0);
    await expect(page.getByText(/Giving from the UK, Europe/)).toHaveCount(0);
  });

  test("only configured currencies are offered, with the any-country sentence", async ({ page }) => {
    await page.goto("/donate");
    await expect(page.getByRole("button", { name: "₦ Naira" })).toBeEnabled();
    await expect(page.getByRole("button", { name: /US dollar/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Pound|Euro/ })).toHaveCount(0);
    await expect(page.getByText(/Amount \(₦ NGN\)/)).toBeVisible();
  });
});

test.describe("donate form (restricted channels, wallets, USD and monthly enabled)", () => {
  test.use({ baseURL: walletURL });

  test("labels the card option Card with network icons", async ({ page }) => {
    await page.goto("/donate");
    const card = page.getByRole("button", { name: "Card", exact: true });
    await expect(card).toBeEnabled();
    for (const icon of ["visa", "mastercard", "verve"]) await expect(card.locator(`svg[data-icon="${icon}"][aria-hidden="true"]`)).toHaveCount(1);
  });

  test("shows Apple Pay and Google Pay with icons, disabled for monthly, inputs preserved", async ({ page }) => {
    await page.goto("/donate");
    for (const [name, icon] of [["Apple Pay", "apple-pay"], ["Google Pay", "google-pay"]]) {
      const button = page.getByRole("button", { name });
      await expect(button).toBeEnabled();
      await expect(button.locator(`svg[data-icon="${icon}"][aria-hidden="true"]`)).toHaveCount(1);
    }
    await page.getByLabel("Email for your receipt").fill("donor@example.org");
    await page.getByLabel("Amount", { exact: false }).first().fill("5000");
    await page.getByRole("button", { name: "Apple Pay" }).click();
    await expect(page.getByRole("button", { name: "Apple Pay" })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Monthly" }).click();
    await expect(page.getByRole("button", { name: "Apple Pay" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Google Pay" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Card", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(/Apple Pay and Google Pay are available for one-time donations/)).toBeVisible();
    await expect(page.getByLabel("Email for your receipt")).toHaveValue("donor@example.org");

    await page.getByRole("button", { name: "One-time" }).click();
    await expect(page.getByRole("button", { name: "Google Pay" })).toBeEnabled();
    await expect(page.getByText(/Apple Pay and Google Pay are available for one-time donations/)).toHaveCount(0);
  });

  test("naira and USD are offered; Amount follows the selected currency; bank is naira only", async ({ page }) => {
    await page.goto("/donate");
    await expect(page.getByRole("button", { name: /Pound|Euro/ })).toHaveCount(0);
    await expect(page.getByText("Giving from the UK, Europe, or anywhere else? Pay with any international Visa, Mastercard, or Verve card—your issuing bank converts from your local currency automatically.")).toBeVisible();
    await expect(page.getByText(/Amount \(₦ NGN\)/)).toBeVisible();
    await page.getByRole("button", { name: "$ US dollar" }).click();
    await expect(page.getByText(/Amount \(\$ USD\)/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Bank, transfer or USSD" })).toBeDisabled();
    await page.getByRole("button", { name: "₦ Naira" }).click();
    await expect(page.getByRole("button", { name: "Bank, transfer or USSD" })).toBeEnabled();
    await page.getByRole("button", { name: "Bank, transfer or USSD" }).click();
    await expect(page.getByRole("button", { name: "Bank, transfer or USSD" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Monthly" }).click();
    await expect(page.getByRole("button", { name: "Bank, transfer or USSD" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Card", exact: true })).toHaveAttribute("aria-pressed", "true");
  });

  test("payment methods fit at 390px without overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/donate");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test("callback page: missing or invalid reference shows a safe alert and a way back", async ({ page }) => {
  for (const url of ["/donate/callback", "/donate/callback?reference=nope"]) {
    await page.goto(url);
    await expect(page.locator("main [role=alert]")).toContainText("Paystack return link");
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
    await expect(page.locator("main [role=alert]")).toBeVisible();
    await expect(page.getByTestId("donation-appreciation")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Return to the donation form" })).toHaveAttribute("href", "/donate");
  }
});
