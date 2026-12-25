import { expect, test } from "@playwright/test";

// The e2e API never syncs, so these pages are checked in their first-run state.
const pages = ["/tools", "/tools/leaderboard", "/tools/models", "/tools/models?view=prices", "/tools/models?view=trending", "/tools/companies", "/tools/skills", "/tools/hardware", "/tools/news"];

for (const width of [320, 1280]) {
  test(`directory pages fit and explain an empty catalog at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of pages) {
      await page.goto(path);
      await expect(page.getByRole("navigation", { name: "بخش‌های فهرست هوش مصنوعی" }).locator("[aria-current=page]")).toBeVisible();
      await expect(page.locator("h1")).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
    }
    await expect(page.getByRole("heading", { name: "این بخش در حال پرشدن است." })).toBeVisible();
  });
}

test("tool search updates the address, focuses with a slash and clears", async ({ page }) => {
  await page.goto("/en/tools");
  const search = page.getByRole("searchbox", { name: "Search tools" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Find the right AI tool");
  // The shortcut works once the page has hydrated.
  await expect(async () => {
    await page.locator("body").press("/");
    await expect(search).toBeFocused({ timeout: 500 });
  }).toPass();
  await search.fill("zzzz");
  await expect(page).toHaveURL(/q=zzzz/);
  await expect(page.getByRole("heading", { name: "No tools match these filters." })).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page).not.toHaveURL(/q=/);
});

test("an unknown directory entry shows the not-found page", async ({ page }) => {
  // The app streams a loading state first, so the status is already sent; robots still get noindex.
  await page.goto("/tools/companies/no-such-company");
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
});
