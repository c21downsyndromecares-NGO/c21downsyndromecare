import { expect, test } from "@playwright/test";

const routes = ["/", "/about", "/programs", "/donate", "/stories", "/events", "/resources", "/volunteer", "/contact", "/faq", "/search", "/privacy"];

for (const route of routes) {
  test(`${route} has exactly one main landmark that the skip link targets`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator("#main-content")).toHaveCount(1);
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.locator("main#main-content")).toHaveCount(1);
    await expect(page.locator(".skip-link")).toHaveAttribute("href", "#main-content");
  });
}

test("home uses person-first copy and clear calls to action", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Explore our programmes/ })).toHaveAttribute("href", "/programs");
  await expect(page.getByRole("link", { name: "Learn about us", exact: true }).first()).toHaveAttribute("href", "/about");
  await expect(page.getByRole("heading", { name: "Areas we focus on" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/Sponsor a child|ability, not disability|Change the world/);
});

// These runs have no published CMS records, so every gated section must be absent.
test("home omits sections that have no published content", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Our volunteers", "Stories shared with care", "Upcoming events", "How can we help?", "Family information"]) {
    await expect(page.getByRole("heading", { name, exact: true })).toHaveCount(0);
  }
});

for (const route of ["/", "/about", "/programs", "/stories", "/events", "/resources", "/faq"]) {
  test(`${route} renders no placeholder cards or "not published" notices`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator("main .empty-state")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(/published yet|currently published|will (appear|be published|be introduced)/i);
  });
}

test("empty pages keep a way forward", async ({ page }) => {
  for (const [route, name] of [["/programs", "Contact our team"], ["/faq", "Contact our team"], ["/stories", "Ask about sharing a story"]]) {
    await page.goto(route);
    await expect(page.locator("main").getByRole("link", { name })).toHaveAttribute("href", "/contact");
  }
});

test("settings is docked in the footer and back to top never covers content at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const settings = page.getByRole("button", { name: "Settings", exact: true });
  await expect(page.locator("#site-footer").getByRole("button", { name: "Settings", exact: true })).toHaveCount(1);
  await expect(settings).toHaveCount(1);
  await settings.click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  await settings.click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeHidden();
  await settings.click();
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();

  const result = await page.evaluate(async () => {
    document.documentElement.style.scrollBehavior = "auto";
    const targets = [...document.querySelectorAll("main a, main button, main p, main h2, main h3, footer a, footer button, footer p, footer input")];
    const overlaps = new Set<string>();
    let shown = false;
    for (let y = 0; y <= document.documentElement.scrollHeight - innerHeight + 40; y += 40) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 20));
      const dock = document.querySelector('[aria-label="Back to top"]')?.getBoundingClientRect();
      if (!dock) continue;
      shown = true;
      for (const target of targets) {
        const box = target.getBoundingClientRect();
        if (Math.min(dock.right, box.right) - Math.max(dock.left, box.left) > 1 && Math.min(dock.bottom, box.bottom) - Math.max(dock.top, box.top) > 1) overlaps.add(target.textContent?.trim() || target.tagName);
      }
    }
    return { shown, overlaps: [...overlaps] };
  });
  expect(result).toEqual({ shown: true, overlaps: [] });
});

test("about heading is short and no empty impact section is shown", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("About us");
  await expect(page.locator("body")).not.toContainText("Success Of Our Completed Projects");
});

test("volunteer form collects only minimal fields", async ({ page }) => {
  await page.goto("/volunteer");
  const form = page.locator("main form");
  for (const name of ["nationality", "originState", "originLga", "residenceState", "residenceLga", "address"]) await expect(form.locator(`[name="${name}"]`)).toHaveCount(0);
  for (const name of ["name", "email", "phone", "skills", "availability", "motivation"]) await expect(form.locator(`[name="${name}"]`)).toHaveCount(1);
});

test("contact copy is neutral and search is clearly labelled", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Contact our team");
  await expect(page.locator("body")).not.toContainText("Help us change a life");
  await page.goto("/search?q=zzzxxyynotfound");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Search our website");
  await expect(page.getByText(/could not find anything/)).toBeVisible();
});

test("/projects and /articles aliases resolve and /admin stays guarded", async ({ page }) => {
  await page.goto("/projects");
  await expect(page).toHaveURL(/\/programs$/);
  await page.goto("/articles");
  await expect(page).toHaveURL(/\/stories$/);
  await page.goto("/admin/sections");
  await expect(page).not.toHaveURL(/\/admin\/sections/);
});
