import { defineConfig } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);
const walletPort = Number(process.env.E2E_WALLET_PORT ?? 3101);
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: /.*\.spec\.ts/,
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    // Use E2E_BROWSER_CHANNEL=chrome to reuse an installed Chrome instead of downloaded Chromium.
    ...(process.env.E2E_BROWSER_CHANNEL ? { channel: process.env.E2E_BROWSER_CHANNEL } : {}),
  },
  webServer: process.env.E2E_BASE_URL ? undefined : [
    {
      command: `npx next start -p ${port} -H 127.0.0.1`,
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      // E2E_ADMIN_FIXTURE enables the static /admin/layout-check page so the signed-in admin shell can be measured without credentials.
      env: { PORT: String(port), E2E_ADMIN_FIXTURE: "1" },
    },
    {
      // Second server with wallets enabled, used by the wallet donate tests (default server keeps card only).
      command: `npx next start -p ${walletPort} -H 127.0.0.1`,
      url: `http://127.0.0.1:${walletPort}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { PORT: String(walletPort), PAYSTACK_RESTRICT_CHANNELS: "true", PAYSTACK_RECURRING_ENABLED: "true", PAYSTACK_ENABLED_CHANNELS: "card,apple_pay,google_pay,bank_transfer,ussd", PAYSTACK_SUPPORTED_CURRENCIES: "NGN,USD" },
    },
  ],
});
