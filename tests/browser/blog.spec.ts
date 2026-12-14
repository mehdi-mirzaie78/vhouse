import { expect, test } from "@playwright/test";

const post = {
  slug: "release-notes", title: "Release notes", kind: "blog", summary: "A fictional release.",
  author: { name: "Darya" }, projectSlug: "sample", published: true,
  body: [
    "## گزارش",
    "vhouse برای برنامه‌نویسان فارسی‌زبان مفید است، نسخهٔ ۲.۰!\nخط دوم",
    "English text with فارسی.",
    "- گزینهٔ یک\n- English item",
    "> [منبع](https://example.org/notes)",
    "```js\n" + "example".repeat(50) + "\n```",
  ].join("\n\n"),
};

test("blog direction, line breaks and localized navigation at phone width", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.route("**/api/hub/articles/release-notes", route => route.fulfill({ json: post }));
  for (const prefix of ["", "/en"]) {
    await page.goto(`${prefix}/blog/release-notes`);
    const article = page.locator("main article");
    await expect(article.locator("h2")).toHaveText("گزارش");
    await expect(article.locator("p").first()).toHaveCSS("direction", "rtl");
    await expect(article.locator("p br")).toHaveCount(1);
    await expect(article.locator("p").nth(1)).toHaveCSS("direction", "ltr");
    await expect(article.locator("li").first()).toHaveCSS("direction", "rtl");
    await expect(article.locator("li").last()).toHaveCSS("direction", "ltr");
    await expect(article.locator("blockquote")).toHaveCSS("direction", "rtl");
    await expect(article.locator("a")).toHaveAttribute("href", "https://example.org/notes");
    await expect(article.locator("pre")).toHaveCSS("direction", "ltr");
    await expect(article.getByRole("button", { name: prefix ? "Copy code" : "کپی کد" })).toBeVisible();
    await expect(page.getByText("Darya", { exact: true })).toBeVisible();
    await expect(page.locator(`a[href="${prefix}/projects/sample"]`)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test("blog code keeps its text, switches colors and copies only the selected block", async ({ page }) => {
  const source = 'const text = "<b>می‌نویسم</b>";\n\n  // مثال  ';
  const body = ["```js\n" + source + "\n```", "```unknown\nsecond\n```", "Inline `example`."].join("\n\n");
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => { document.body.dataset.copied = text; } },
    });
  });
  await page.route("**/api/hub/articles/release-notes", route => route.fulfill({ json: { ...post, body } }));
  await page.goto("/en/blog/release-notes");
  const article = page.locator("main article");
  const blocks = article.locator("figure");
  await expect(blocks).toHaveCount(2);
  const code = blocks.first().locator("code");
  const keyword = code.locator("span").first();
  await expect(keyword).toBeVisible({ timeout: 15000 });
  expect(await code.textContent()).toBe(source);
  await expect(code.locator("b")).toHaveCount(0);
  await expect(blocks.last().locator("code")).toHaveText("second");
  await expect(blocks.last().locator("code span")).toHaveCount(0);
  const dark = await keyword.evaluate(el => getComputedStyle(el).color);
  await page.evaluate(() => { document.documentElement.dataset.theme = "light"; });
  await expect(keyword).not.toHaveCSS("color", dark);
  expect(await code.textContent()).toBe(source);
  await blocks.first().getByRole("button", { name: "Copy code" }).press("Enter");
  await expect(blocks.first().getByRole("button")).toHaveAccessibleName("Copied");
  expect(await page.locator("body").getAttribute("data-copied")).toBe(source);
  await blocks.last().getByRole("button", { name: "Copy code" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-copied", "second");
});

test("denied clipboard access leaves the code available to copy manually", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async () => { throw new Error("Denied"); } },
    });
  });
  await page.route("**/api/hub/articles/release-notes", route => route.fulfill({ json: post }));
  await page.goto("/en/blog/release-notes");
  const block = page.locator("main article figure");
  await block.getByRole("button", { name: "Copy code" }).click();
  await expect(block.getByRole("alert")).toContainText("Select and copy");
  await expect(block.locator("code")).toHaveText("example".repeat(50));
});

test("shared article routes keep non-blog content literal and locked bodies hidden", async ({ page }) => {
  await page.route("**/api/hub/articles/release-notes", route =>
    route.fulfill({ json: { ...post, kind: "story", audioUrl: "/example.mp3" } }));
  await page.goto("/stories/release-notes");
  await expect(page.locator("main article")).toContainText("## گزارش");
  await expect(page.locator("main article h2")).toHaveCount(0);
  await expect(page.locator("main audio")).toHaveAttribute("src", "/example.mp3");

  await page.route("**/api/hub/articles/locked", route =>
    route.fulfill({ json: { ...post, premium: true, locked: true, body: "" } }));
  await page.goto("/en/blog/locked");
  await expect(page.locator('main a[href="/en/plus"]')).toBeVisible();
  await expect(page.locator("main article, main audio")).toHaveCount(0);
});
