import { expect, test, type APIRequestContext } from "@playwright/test";

const post = {
  slug: "release-notes", title: "Release notes", kind: "blog", summary: "A fictional release.",
  projectSlug: "hamnevesht", published: true, audioUrl: "https://example.org/notes.mp3",
  body: [
    "## گزارش",
    "vhouse برای برنامه‌نویسان فارسی‌زبان مفید است، نسخهٔ ۲.۰!\nخط دوم",
    "English text with فارسی.",
    "- گزینهٔ یک\n- English item",
    "> [منبع](https://example.org/notes)",
    "```js\n" + "example".repeat(50) + "\n```",
  ].join("\n\n"),
};

// Next fetches the article on the server. Publish through a separate session so the browser stays anonymous.
async function publish(request: APIRequestContext, changes: Partial<typeof post> & { premium?: boolean } = {}) {
  const login = await request.post("/api/auth/login", {
    data: { email: "maker@vhouse.local", password: "VHouse-demo-2026" },
  });
  await expect(login).toBeOK();
  const saved = await request.post("/api/admin/articles", { data: { ...post, ...changes } });
  await expect(saved).toBeOK();
}

test("blog direction, line breaks and localized navigation at phone width", async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await publish(request);
  for (const prefix of ["", "/en"]) {
    const response = await page.goto(`${prefix}/blog/release-notes`);
    expect((await response!.text()).includes('<h2 dir="rtl">گزارش</h2>')).toBe(true);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "article");
    const schema = await page.locator('main script[type="application/ld+json"]').textContent();
    expect(JSON.parse(schema!)).toMatchObject({ "@type": "BlogPosting", headline: post.title });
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
    await expect(page.getByText("علی رضایی", { exact: true })).toBeVisible();
    await expect(page.locator("main audio")).toHaveAttribute("src", post.audioUrl);
    await expect(page.locator(`main a[href="${prefix}/blog"]`)).toBeVisible();
    await expect(page.locator(`main a[href="${prefix}/projects/hamnevesht"]`)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test("blog code keeps its text, switches colors and copies only the selected block", async ({ page, request }) => {
  const source = 'const text = "<b>می‌نویسم</b>";\n\n  // مثال  ';
  const body = ["```js\n" + source + "\n```", "```unknown\nsecond\n```", "Inline `example`."].join("\n\n");
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => { document.body.dataset.copied = text; } },
    });
  });
  await publish(request, { slug: "code-sample", body });
  await page.goto("/en/blog/code-sample");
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

test("denied clipboard access leaves the code available to copy manually", async ({ page, request }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async () => { throw new Error("Denied"); } },
    });
  });
  await publish(request, { slug: "manual-copy" });
  await page.goto("/en/blog/manual-copy");
  const block = page.locator("main article figure");
  await block.getByRole("button", { name: "Copy code" }).click();
  await expect(block.getByRole("alert")).toContainText("Select and copy");
  await expect(block.locator("code")).toHaveText("example".repeat(50));
});

test("shared article routes keep non-blog content literal and locked bodies hidden", async ({ page, request }) => {
  await publish(request, { slug: "plain-story", kind: "story" });
  for (const section of ["stories", "blog"]) {
    await page.goto(`/${section}/plain-story`);
    await expect(page.locator("main article")).toContainText("## گزارش");
    await expect(page.locator("main article h2")).toHaveCount(0);
    await expect(page.locator("main audio")).toHaveAttribute("src", post.audioUrl);
    await expect(page.locator('main script[type="application/ld+json"]')).toHaveCount(0);
  }

  await publish(request, { slug: "locked", premium: true });
  const response = await page.goto("/en/blog/locked");
  expect(await response!.text()).not.toMatch(/English text with|notes\.mp3/);
  await expect(page.locator('main a[href="/en/plus"]')).toBeVisible();
  await expect(page.locator("main article, main audio")).toHaveCount(0);
});
