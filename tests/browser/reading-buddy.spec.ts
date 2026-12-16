import { expect, test } from "@playwright/test";

test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: "vhouse-locale", value: "en", url: baseURL! }]);
});

test("buddy drinks coffee, lights a cigarette, stops smoke and respects live motion preferences", async ({ page }) => {
  await page.goto("/blog");
  await page.getByRole("button", { name: "Open buddy menu", exact: true }).click();
  const menu = page.getByRole("region", { name: "Buddy activities" });
  await menu.getByRole("button", { name: "Coffee", exact: true }).click();
  await menu.getByRole("button", { name: "Take a sip" }).click();
  await expect(menu.getByRole("button", { name: "Enjoying…" })).toBeDisabled();
  await expect(menu.getByRole("button", { name: "Take a sip" })).toBeEnabled();
  await menu.getByRole("button", { name: "Cigarette", exact: true }).click();
  await menu.getByRole("button", { name: "Flick the lighter" }).click();
  await expect(menu.getByRole("button", { name: "Put it out" })).toBeVisible();
  const smoke = page.locator("canvas[aria-hidden='true']");
  await expect(smoke).toBeVisible();
  await expect(smoke).toHaveCSS("pointer-events", "none");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(smoke).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(smoke).toBeVisible();
  await menu.getByRole("button", { name: "Put it out" }).click();
  await expect(smoke).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Open buddy menu", exact: true })).toBeFocused();
});

test("buddy position and minimized state persist and stay above mobile navigation", async ({ page }) => {
  await page.goto("/projects");
  const buddy = page.getByRole("complementary", { name: "Reading buddy", exact: true });
  const handle = page.getByRole("button", { name: "Move buddy with arrow keys or drag" });
  await expect(handle).toBeVisible();
  const before = (await buddy.boundingBox())!;
  await handle.focus();
  await page.keyboard.press("ArrowRight");
  expect((await buddy.boundingBox())!.x).toBeCloseTo(before.x + 20, 0);
  await page.reload();
  await expect(handle).toBeVisible();
  expect((await buddy.boundingBox())!.x).toBeCloseTo(before.x + 20, 0);
  await page.getByRole("button", { name: "Open buddy menu", exact: true }).click();
  await page.getByRole("button", { name: "Minimize buddy" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Open buddy menu", exact: true })).toBeVisible();
  await expect(handle).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 680 });
  await page.getByRole("button", { name: "Open buddy menu", exact: true }).click();
  const menu = page.getByRole("region", { name: "Buddy activities" });
  await expect(menu).toBeVisible();
  const bounds = (await menu.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
  const pet = (await buddy.boundingBox())!;
  expect(pet.y + pet.height).toBeLessThan(610);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("buddy works when local storage is unavailable", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, "localStorage", { get() { throw new Error("Storage disabled"); } }); });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/blog");
  await page.getByRole("button", { name: "Open buddy menu", exact: true }).click();
  await page.getByRole("button", { name: "Daydream", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Quiet company" })).toBeVisible();
  await page.getByRole("button", { name: "Minimize buddy" }).click();
  await expect(page.getByRole("button", { name: "Open buddy menu", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
