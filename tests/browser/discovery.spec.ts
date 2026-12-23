import { expect, test } from "@playwright/test";

test("mobile discovery tracks views and keeps saved projects across reloads", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/en/explore");
  const actions = page.locator("[data-surface=explore]");
  const events = () => page.evaluate(() => (window as Window & { dataLayer?: ArrayLike<string>[] })
    .dataLayer?.filter(item => item[0] === "event").map(item => item[1]) ?? []);
  await expect.poll(events).toContain("explore_open");
  const feed = page.getByRole("region", { name: "Explore projects" });
  for (let index = 1; index <= 2; index++) {
    await feed.press("ArrowDown");
    await expect.poll(async () => (await events()).filter(name => name === "explore_swipe").length).toBe(index);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("vhouse:seen-projects") || "[]").length)).toBe(index + 1);
  }
  await expect.poll(events).toContain("explore_three");
  const save = actions.getByRole("button", { name: "Save project" });
  await save.click();
  await expect(save).toHaveAttribute("aria-pressed", "true");
  expect((await events()).filter(name => name === "project_save")).toHaveLength(1);
  await actions.getByRole("button", { name: "Share" }).click();
  const dialog = page.locator("dialog[open]");
  for (const [name, source] of [["X", "x"], ["Telegram", "telegram"]]) {
    const href = await dialog.getByRole("link", { name, exact: true }).getAttribute("href");
    const target = new URL(new URL(href!).searchParams.get("url")!);
    expect(target.searchParams.get("utm_source")).toBe(source);
    expect(target.pathname).toMatch(/^\/en\/projects\//);
  }
  await page.keyboard.press("Escape");
  await actions.getByRole("button", { name: "Comments" }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/en/saved");
  const saved = page.getByRole("heading", { name: "Saved on this device" });
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(saved).toBeVisible();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(saved).toHaveCount(0);
  await page.goto("/en/projects");
  await page.getByRole("button", { name: "Quick preview" }).first().click();
  await expect(dialog.getByRole("link", { name: "View project" })).toBeVisible();
});
