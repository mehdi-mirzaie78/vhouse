import { expect, test, type Page } from "@playwright/test";

async function offerInstall(page: Page) {
  await page.waitForFunction(() => document.querySelector("#launches article"));
  await page.evaluate(() => window.dispatchEvent(new Event("beforeinstallprompt", { cancelable: true })));
}

test("install invitation is consumed on first display even without dismissal", async ({ page }) => {
  await page.goto("/");
  await offerInstall(page);
  await expect(page.locator("#install-title")).toBeVisible({ timeout: 8000 });
  await page.reload();
  await offerInstall(page);
  await page.waitForTimeout(3000);
  await expect(page.locator("#install-title")).toHaveCount(0);
});

test("iOS skips quiet pages and respects old dismissals even after expiry", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1" });
  await page.goto("/login");
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => localStorage.getItem("vhouse:install-shown"))).toBeNull();
  await page.evaluate(() => localStorage.setItem("vhouse:install-dismissed", "1"));
  await page.goto("/");
  await page.waitForTimeout(3000);
  await expect(page.locator("#install-title")).toHaveCount(0);
  await page.close();
});
