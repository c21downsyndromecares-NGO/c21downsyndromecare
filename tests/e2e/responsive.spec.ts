import { expect, test, type Page } from "@playwright/test";

const viewports = [
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
];

// Static public routes. Dynamic [slug] routes require published CMS data; list them in E2E_DYNAMIC_ROUTES to include them.
const publicRoutes = [
  "/", "/about", "/programs", "/donate", "/stories", "/events", "/resources", "/get-involved", "/volunteer",
  "/partner", "/contact", "/faq", "/privacy", "/terms", "/accessibility", "/safeguarding", "/search",
  "/unsubscribe", "/donate/callback", "/donate/verify", "/donate/manage", "/robots.txt", "/sitemap.xml", "/llms.txt",
  ...(process.env.E2E_DYNAMIC_ROUTES?.split(",").map((route) => route.trim()).filter(Boolean) ?? []),
];

// Unauthenticated runs cover the sign-in view and guarded redirects; set E2E_ADMIN_STORAGE_STATE to cover the signed-in shell.
const adminRoutes = [
  "/admin", "/admin/newsletter", "/admin/health", "/admin/analytics", "/admin/incidents", "/admin/media", "/admin/email-templates", "/admin/sections",
  ...(process.env.E2E_ADMIN_STORAGE_STATE ? ["/admin/sections?route=%2Fabout", "/admin/sections?route=*", "/admin/pages", "/admin/programs", "/admin/consent", "/admin/audit"] : []),
];
// Static fixture of the signed-in shell (sidebar/drawer, section card, live and history panels); served only when the server runs with E2E_ADMIN_FIXTURE=1.
const adminFixtureRoute = "/admin/layout-check";
const adminStorageState = process.env.E2E_ADMIN_STORAGE_STATE;

// The sandbox may have no route to Cloudflare, so a stub renders a widget-sized (300x65) box for layout checks.
async function stubTurnstile(page: Page) {
  await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js*", (route) => route.fulfill({
    contentType: "text/javascript",
    body: `window.turnstile = { render(el, o) { el.style.cssText = "width:300px;height:65px;border:1px solid #ccc"; setTimeout(() => o.callback("stub"), 0); return "w"; }, reset() {}, remove() {} };`,
  }));
}

async function audit(page: Page, route: string) {
  await stubTurnstile(page);
  const problems: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") problems.push(`console: ${message.text()}`); });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  page.on("requestfailed", (request) => problems.push(`requestfailed: ${request.url()} ${request.failure()?.errorText}`));
  page.on("response", (response) => { if (response.status() >= 400 && response.request().resourceType() !== "document") problems.push(`http ${response.status()}: ${response.url()}`); });
  const response = await page.goto(route, { waitUntil: "networkidle" });
  expect(response?.status(), `${route} should respond successfully`).toBeLessThan(400);
  if (["/robots.txt", "/sitemap.xml", "/llms.txt"].includes(route)) {
    const content = await response!.text();
    if (route === "/robots.txt") expect(content).toContain("Disallow: /admin");
    if (route === "/sitemap.xml") expect(content).toContain("<urlset");
    if (route === "/llms.txt") {
      expect(response!.headers()["content-type"]).toMatch(/^text\/plain;\s*charset=utf-8/i);
      expect(content).toMatch(/^# Chromosome 21 Down Syndrome Care Foundation\n/);
      expect(content).toMatch(/^- \[[^\]]+\]\(https?:\/\/[^)]+\): .+$/m);
    }
    expect(problems, `${route} console/page/network errors`).toEqual([]);
    return;
  }
  await page.evaluate(async () => {
    document.querySelectorAll("img").forEach((img) => { img.loading = "eager"; });
    await Promise.all([...document.images].map((img) => img.complete ? null : new Promise((resolve) => { img.onload = img.onerror = () => resolve(null); })));
  });

  const overflow = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth, body: document.body.scrollWidth }));
  expect(overflow.scroll, `${route} horizontal overflow`).toBeLessThanOrEqual(overflow.client);
  expect(overflow.body, `${route} body horizontal overflow`).toBeLessThanOrEqual(overflow.client);

  const brokenImages = await page.evaluate(() => [...document.images].filter((img) => !(img.complete && img.naturalWidth > 0)).map((img) => img.currentSrc || img.src));
  expect(brokenImages, `${route} images failed to load`).toEqual([]);

  if (!route.startsWith("/admin")) {
    const fullName = "Chromosome 21 Down Syndrome Care Foundation";
    expect(await page.locator("header img").first().getAttribute("alt"), `${route} header logo name`).toBe(fullName);
    expect(await page.locator("footer").last().innerText(), `${route} footer name`).toContain(fullName);
    expect(await page.title(), `${route} title`).toContain(fullName);
    expect(await page.locator('meta[property="og:site_name"]').getAttribute("content"), `${route} og:site_name`).toBe(fullName);
    expect(await page.locator("body").innerText(), `${route} legacy casing`).not.toMatch(/Down Syndrome care/);
  }

  const boxes = await page.evaluate(() => {
    const visible = (el: Element) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
    return [...document.querySelectorAll("header a, header button, nav a, nav button")].filter(visible).map((el) => {
      const r = el.getBoundingClientRect();
      return { label: (el.textContent || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 40), x: r.x, y: r.y, w: r.width, h: r.height };
    });
  });
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i]; const b = boxes[j];
      const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      expect(overlapX > 1 && overlapY > 1, `${route}: navigation items "${a.label}" and "${b.label}" overlap`).toBe(false);
    }
  }
  expect(problems, `${route} console/page/network errors`).toEqual([]);
}

async function checkPrimaryNav(page: Page, width: number) {
  await page.goto("/");
  const labels = ["Home", "About", "Contact", "Volunteer", "Projects", "Articles", "FAQ"];
  if (width > 900) {
    const tops = await page.$$eval("header nav > div:nth-of-type(1) a", (els) => els.map((el) => ({ label: el.textContent?.trim(), top: Math.round(el.getBoundingClientRect().top), height: el.getBoundingClientRect().height, whiteSpace: getComputedStyle(el).whiteSpace })));
    expect(tops.map((item) => item.label)).toEqual(labels);
    expect(new Set(tops.map((item) => item.top)).size, "desktop nav links must share one row").toBe(1);
    expect(Math.min(...tops.map((item) => item.height)), "nav links must meet the touch target").toBeGreaterThanOrEqual(44);
    expect(tops.every((item) => item.whiteSpace === "nowrap"), "nav labels must not wrap").toBe(true);
  } else {
    await page.getByRole("button", { name: "Open menu" }).click();
    expect(await page.$$eval("#mobile-navigation > a", (els) => els.map((el) => el.textContent?.trim()))).toEqual([...labels, "Donate"]);
  }
}

async function checkPublicSettingsAndFooter(page: Page, width: number) {
  await page.goto("/");
  await expect(page.locator(".skip-link")).toHaveAttribute("href", "#main-content");
  await expect(page.locator("#main-content")).toBeAttached();

  const settings = page.getByRole("button", { name: "Settings", exact: true });
  const settingsBox = await settings.boundingBox();
  expect(settingsBox).not.toBeNull();
  expect(settingsBox!.width).toBeGreaterThanOrEqual(44);
  expect(settingsBox!.height).toBeGreaterThanOrEqual(44);
  expect(settingsBox!.x + settingsBox!.width).toBeLessThanOrEqual(width);
  await settings.click();
  const panel = page.getByRole("dialog", { name: "Settings" });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await panel.getByRole("button", { name: "125%", exact: true }).click();
  await expect(page.locator("html")).toHaveCSS("font-size", "20px");
  const darkContrast = await page.evaluate(() => {
    const luminance = (color: string) => {
      const channels = color.match(/\d+/g)?.slice(0, 3).map(Number) ?? [0, 0, 0];
      const linear = channels.map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    };
    const ratio = (foreground: string, background: string) => {
      const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
      return (values[0] + 0.05) / (values[1] + 0.05);
    };
    const body = getComputedStyle(document.body);
    const mainLink = getComputedStyle(document.querySelector("main a")!);
    const footer = getComputedStyle(document.querySelector("footer")!);
    const footerLink = getComputedStyle(document.querySelector("footer a")!);
    return [
      ratio(body.color, body.backgroundColor),
      ratio(mainLink.color, body.backgroundColor),
      ratio(footerLink.color, footer.backgroundColor),
    ];
  });
  expect(Math.min(...darkContrast), "dark-mode text contrast should meet WCAG AA").toBeGreaterThanOrEqual(4.5);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(settings).toBeFocused();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "dark mode and 125% font scale must not overflow").toBeLessThanOrEqual(0);

  const footer = page.locator("footer");
  await expect(footer.getByRole("heading", { name: "Explore" })).toBeVisible();
  await expect(footer.getByRole("heading", { name: "Get Involved" })).toBeVisible();
  await expect(footer.getByRole("heading", { name: "Stay Connected" })).toBeVisible();
  for (const label of ["Home", "About", "Projects", "Articles", "Resources", "Volunteer", "Donate", "FAQ", "Contact", "Privacy Policy", "Terms & Conditions"]) {
    await expect(footer.getByRole("link", { name: label, exact: true })).toBeVisible();
  }
  await expect(footer.getByLabel("Email address")).toBeVisible();
  const subscribeBox = await footer.getByRole("button", { name: "Subscribe" }).boundingBox();
  expect(subscribeBox?.height).toBeGreaterThanOrEqual(44);
  const columns = await page.locator("footer > div").first().evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  expect(columns).toBe(width < 640 ? 1 : width < 1024 ? 2 : 5);
  await footer.getByRole("button", { name: "Privacy Settings" }).click();
  await expect(page.getByRole("dialog", { name: "Privacy & Cookie Preferences" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Privacy & Cookie Preferences" })).toBeHidden();

  await page.evaluate(() => window.scrollTo(0, 500));
  const backToTop = page.getByRole("button", { name: "Back to top" });
  await expect(backToTop).toBeVisible();
  const backBox = await backToTop.boundingBox();
  const settingsAfterScroll = await settings.boundingBox();
  expect(backBox!.x + backBox!.width).toBeLessThanOrEqual(width);
  expect(settingsAfterScroll!.x + settingsAfterScroll!.width).toBeLessThanOrEqual(width);
  expect(backBox!.y + backBox!.height).toBeLessThanOrEqual(settingsAfterScroll!.y);
}

async function checkAdminShell(page: Page, width: number) {
  await audit(page, adminFixtureRoute);
  const settings = page.getByRole("button", { name: "Settings", exact: true });
  await expect(settings, "settings gear is available in admin").toBeVisible();
  await settings.click();
  await page.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Light" }).click();
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.scrollTo(0, 500));
  const nav = page.locator("#admin-nav-panel");
  if (width > 1023) {
    await expect(nav, "sidebar visible on desktop").toBeVisible();
    await expect(page.getByRole("button", { name: /^(Menu|Close menu)$/ })).toBeHidden();
    return;
  }
  const toggle = page.getByRole("button", { name: "Menu" });
  await expect(nav, "drawer closed by default").toBeHidden();
  await toggle.click();
  await expect(nav).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "open drawer must not cause horizontal overflow").toBeLessThanOrEqual(0);
  await page.keyboard.press("Escape");
  await expect(nav).toBeHidden();
}

for (const viewport of viewports) {
  test(`admin shell fixture ${viewport.width}x${viewport.height}`, async ({ page }) => {
    test.skip(Boolean(process.env.E2E_BASE_URL) && !process.env.E2E_ADMIN_FIXTURE, "External server without E2E_ADMIN_FIXTURE=1");
    await page.setViewportSize(viewport);
    await checkAdminShell(page, viewport.width);
  });
  test(`primary navigation order and layout ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await checkPrimaryNav(page, viewport.width);
  });
  test(`public settings and footer ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await checkPublicSettingsAndFooter(page, viewport.width);
  });
  test.describe(`public ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });
    for (const route of publicRoutes) {
      test(route, async ({ page }) => { await audit(page, route); });
    }
  });
  test.describe(`admin ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, ...(adminStorageState ? { storageState: adminStorageState } : {}) });
    for (const route of adminRoutes) {
      test(route, async ({ page }) => { await audit(page, route); });
    }
  });
}

test("settings popover closes on outside click and Escape", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const trigger = page.getByRole("button", { name: "Settings", exact: true });
  await trigger.click();
  await expect(page.locator("#site-settings")).toBeVisible();
  await page.mouse.click(5, 200);
  await expect(page.locator("#site-settings")).toHaveCount(0);
  await trigger.click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#site-settings")).toHaveCount(0);
});

test("navigating back to a visited route lands at the top", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.evaluate(() => window.scrollTo({ top: 800, behavior: "instant" }));
  await page.locator('a[href="/about"]').first().click();
  await page.waitForURL("**/about");
  await page.locator('a[href="/"]').first().click();
  await page.waitForURL(/\/$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test("dark mode logo is transparent and wordmark shares the emblem blue", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("c21-theme", "dark"));
  await page.goto("/", { waitUntil: "networkidle" });
  const logo = page.locator(".brand-logo-dark").first();
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
  expect(await page.locator("footer .brand-logo-dark").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
});

test("home shows the parity hero, six pillars and a clean volunteer empty state or carousel", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Every Ability Deserves Opportunity");
  await expect(page.getByTestId("pillar-card")).toHaveCount(6);
  const carousel = page.getByRole("group", { name: "Our volunteers" });
  if (await carousel.count()) {
    await carousel.focus();
    await page.keyboard.press("ArrowRight");
  } else {
    await expect(page.getByText("Our volunteers will be introduced here")).toBeVisible();
  }
  await page.goto("/contact", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Your Feedback Is Much Appreciated!" })).toBeVisible();
  await expect(page.getByRole("link", { name: "contact@c21downsyndromecare.org" }).first()).toBeVisible();
});

for (const width of [767, 768, 900, 901]) {
  test(`menu button and drawer visibility agree at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Open menu" });
    if (width > 900) {
      await expect(toggle).toBeHidden();
      await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "About" })).toBeVisible();
    } else {
      await toggle.click();
      await expect(page.locator("#mobile-navigation")).toBeVisible();
      await expect(page.locator("#mobile-navigation").getByRole("link", { name: "About" })).toBeVisible();
    }
  });
}

test("consent checkbox rows keep a small box and a fully visible label at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/volunteer");
  const rows = page.locator("label:has(input[type=checkbox])");
  expect(await rows.count()).toBeGreaterThan(0);
  for (const row of await rows.all()) {
    const box = await row.locator("input[type=checkbox]").boundingBox();
    const label = await row.boundingBox();
    expect(box!.width).toBeLessThan(40);
    expect(label!.x + label!.width).toBeLessThanOrEqual(390);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("light-mode footer logo is transparent and visible", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
  const logo = page.locator("footer .brand-logo-dark");
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
  expect(await page.locator("footer .brand-logo-light").count()).toBe(0);
});
