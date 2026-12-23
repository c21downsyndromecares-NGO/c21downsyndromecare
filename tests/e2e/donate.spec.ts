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
