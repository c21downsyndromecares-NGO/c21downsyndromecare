import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

test.skip(Boolean(process.env.E2E_BASE_URL) && !process.env.E2E_ADMIN_FIXTURE, "External server without E2E_ADMIN_FIXTURE=1");

const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
  { name: "small-mobile", width: 360, height: 800 },
];
const views = ["login", "challenge", "totp", "enroll", "enroll-off", "manage"] as const;
const shots = process.env.E2E_SCREENSHOT_DIR;

async function open(page: Page, view: string) {
  const problems: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto(`/admin/layout-check/mfa?view=${view}`, { waitUntil: "networkidle" });
  return problems;
}

for (const viewport of viewports) {
  for (const view of views) {
    test(`admin MFA ${view} ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const problems = await open(page, view);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, "horizontal overflow").toBeLessThanOrEqual(0);
      const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("main button, main input, main a")]
        .filter((el) => el.offsetParent !== null && !el.closest(".sr-only"))
        .map((el) => ({ label: el.textContent?.trim() || el.id, box: el.getBoundingClientRect() }))
        .filter(({ box }) => box.height < 44)
        .map(({ label, box }) => `${label}: ${Math.round(box.width)}x${Math.round(box.height)}`));
      // The return-to-site text link is inline prose; every control must be at least 44px tall.
      expect(small.filter((item) => !item.startsWith("Return to")), "touch targets under 44px").toEqual([]);
      await expect(page.locator('[role="status"][aria-live="polite"]').first()).toBeAttached();
      expect(problems).toEqual([]);
      if (shots && ["login", "enroll-off", "manage"].includes(view)) {
        mkdirSync(shots, { recursive: true });
        await page.screenshot({ path: `${shots}/${view}-${viewport.name}-${viewport.width}x${viewport.height}.png`, fullPage: true });
      }
    });
  }
}

test("TOTP-only challenge auto-focuses a numeric one-time-code input", async ({ page }) => {
  await open(page, "totp");
  const input = page.locator("#admin-mfa-code");
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("inputmode", "numeric");
  await expect(input).toHaveAttribute("autocomplete", "one-time-code");
});

test("passkey is the primary action when available and keyboard focus is visible", async ({ page }) => {
  await open(page, "challenge");
  const passkey = page.getByRole("button", { name: /Use fingerprint \/ passkey/ });
  await expect(passkey).toBeVisible();
  await page.keyboard.press("Tab");
  const outline = await page.evaluate(() => { const el = document.activeElement as HTMLElement; return getComputedStyle(el).outlineStyle; });
  expect(outline).not.toBe("none");
});

test("invalid code shows inline feedback and the site banner", async ({ page }) => {
  await open(page, "totp");
  await page.locator("#admin-mfa-code").fill("12");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.locator("#admin-mfa-code-error")).toHaveText(/6-digit code/);
  await expect(page.locator("#admin-mfa-code")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("[role=alert][aria-atomic]")).toContainText("Code needed");
});

test("copying the setup key shows Copied feedback", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
  await open(page, "enroll");
  await page.getByRole("button", { name: "Copy setup key" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
});

test("login offers a primary passkey option above the password form", async ({ page }) => {
  await open(page, "login");
  const passkey = page.getByRole("button", { name: "Sign in with Passkey / Fingerprint" });
  await expect(passkey).toBeVisible();
  const [a, b] = await Promise.all([passkey.boundingBox(), page.locator("#e").boundingBox()]);
  expect(a!.y).toBeLessThan(b!.y);
  await expect(page.getByText("Sign in directly with your fingerprint, face or screen lock—no authenticator code needed.")).toBeVisible();
});

test("security page passkey card explains direct sign-in", async ({ page }) => {
  await open(page, "manage");
  await expect(page.getByText("Sign in directly with your fingerprint, face or screen lock without needing an authenticator code.")).toBeVisible();
  await expect(page.getByText("Two-step verification still applies")).toHaveCount(0);
});

test("WebAuthn MFA switched off shows a calm note, hides the passkey button and no alert", async ({ page }) => {
  await open(page, "enroll-off");
  await expect(page.getByTestId("webauthn-unavailable")).toHaveText("Authenticator app is active for two-step verification.");
  await expect(page.getByText("Authenticator app is active for two-step verification.")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /fingerprint \/ passkey instead/ })).toHaveCount(0);
  await expect(page.locator("[role=alert][aria-atomic]")).not.toContainText(/./);
});
