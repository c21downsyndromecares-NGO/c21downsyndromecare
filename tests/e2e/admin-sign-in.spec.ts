import { createServer, type Server } from "node:http";
import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

// Build and serve with NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329 and a dummy
// NEXT_PUBLIC_SUPABASE_ANON_KEY; set E2E_AUTH_MOCK_URL to the same URL for this spec.
const mockUrl = "http://127.0.0.1:54329";
const cancelled = "Passkey sign-in was cancelled or timed out. Please try again, or sign in with your email and password.";
const incorrect = "The email or password is incorrect. Please try again.";
let server: Server;

test.describe("admin sign-in errors against a local auth stub", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(process.env.E2E_AUTH_MOCK_URL !== mockUrl, "Requires a build configured for the local auth stub");

  test.beforeAll(async () => {
    server = createServer((request, response) => {
      response.setHeader("Access-Control-Allow-Origin", process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100");
      response.setHeader("Access-Control-Allow-Headers", "*");
      response.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
      response.setHeader("Content-Type", "application/json");
      response.setHeader("X-Supabase-Api-Version", "2024-01-01");
      if (request.method === "OPTIONS") { response.writeHead(204).end(); return; }
      if (request.url?.startsWith("/auth/v1/token")) {
        response.writeHead(400).end(JSON.stringify({ code: "invalid_credentials", msg: "Invalid login credentials" }));
        return;
      }
      response.writeHead(404).end(JSON.stringify({ message: "Unexpected auth request" }));
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(54329, "127.0.0.1", resolve);
    });
  });
  test.afterAll(async () => {
    if (server?.listening) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });

  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 800 }]) {
    test(`cancelled passkey has one actionable alert at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: "reduce" });
      // The stub is local; remove the production CSP only from this test document.
      await page.route("**/admin", async (route) => {
        if (route.request().method() !== "GET") return route.continue();
        const response = await route.fetch();
        const headers = { ...response.headers() };
        delete headers["content-security-policy"];
        await route.fulfill({ response, headers });
      });
      await page.route(`${mockUrl}/auth/v1/passkeys/authentication/options`, (route) => route.fulfill({
        headers: { "Access-Control-Allow-Origin": process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100" },
        json: { challenge_id: "test", options: { challenge: "AQIDBA", rpId: "127.0.0.1", timeout: 60000 } },
      }));
      await page.addInitScript(() => {
        Object.defineProperty(navigator.credentials, "get", { value: async () => { throw new DOMException("User cancelled", "NotAllowedError"); } });
      });
      await page.goto("/admin");
      await page.getByRole("button", { name: "Sign in with Passkey / Fingerprint" }).click();
      const banner = page.getByTestId("site-error-banner");
      await expect(banner).toContainText(cancelled);
      await expect(page.getByText(cancelled, { exact: true })).toHaveCount(1);
      await expect(banner).not.toContainText(/register a passkey/i);
      await expect(page.getByRole("button", { name: "Sign in with Passkey / Fingerprint" })).toBeEnabled();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect.poll(async () => {
        const [alertBox, logoBox] = await Promise.all([banner.boundingBox(), page.locator("main .brand-logo:visible").boundingBox()]);
        return alertBox && logoBox ? logoBox.y - (alertBox.y + alertBox.height) : -1;
      }, { message: "the alert must not cover the logo" }).toBeGreaterThanOrEqual(0);
      if (process.env.E2E_SCREENSHOT_DIR) {
        mkdirSync(process.env.E2E_SCREENSHOT_DIR, { recursive: true });
        await page.screenshot({ path: `${process.env.E2E_SCREENSHOT_DIR}/passkey-cancelled-${viewport.width}x${viewport.height}.png`, fullPage: true });
      }
    });
  }

  test("invalid email or password produces the same single alert", async ({ page }) => {
    await page.goto("/admin");
    for (const email of ["admin@example.test", "unknown@example.test"]) {
      await page.getByLabel("Email address").fill(email);
      await page.getByLabel("Password").fill("incorrect-password");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page.getByTestId("site-error-banner")).toContainText(incorrect);
      await expect(page.getByText(incorrect, { exact: true })).toHaveCount(1);
      await expect(page.locator("form").getByText(incorrect)).toHaveCount(0);
      await page.evaluate(() => window.scrollTo(0, 0));
      const [alertBox, logoBox] = await Promise.all([page.getByTestId("site-error-banner").boundingBox(), page.locator("main .brand-logo:visible").boundingBox()]);
      expect(logoBox!.y).toBeGreaterThanOrEqual(alertBox!.y + alertBox!.height);
      await page.getByRole("button", { name: "Dismiss error" }).click();
    }
  });
});
