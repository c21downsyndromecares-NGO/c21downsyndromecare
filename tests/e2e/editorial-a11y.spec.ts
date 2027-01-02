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

test("programmes, stories and FAQ empty states are never dead ends", async ({ page }) => {
  await page.goto("/programs");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Current programmes");
  await expect(page.locator("main").getByRole("link", { name: "Contact our team" }).first()).toHaveAttribute("href", "/contact");
  await page.goto("/faq");
  await expect(page.locator("main").getByRole("link", { name: "Contact our team" })).toHaveAttribute("href", "/contact");
  await page.goto("/stories");
  await expect(page.getByText(/appropriate consent and editorial approval/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Ask about sharing a story" })).toHaveAttribute("href", "/contact");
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
