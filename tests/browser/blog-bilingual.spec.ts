import { expect, test, type Page } from "@playwright/test";

const persian = "vhouse برای برنامه‌نویسان فارسی‌زبان مفید است، نسخهٔ ۲.۰!";
const english = "An English paragraph with فارسی.";
const source = [
  "## گزارش امروز", persian, english, "### Details",
  "- اولین مورد\n- English item", "1. First\n2. دومین مورد",
  "> [سلام](https://example.org/very-long-english-url) `const longEnglishCode = true`",
  "```js\n'فارسی'\n```", "Hi تو",
].join("\n\n");

async function open(page: Page, body = source, locale = "/en") {
  await page.route("**/api/me/blogs/mixed", route => route.fulfill({ json: {
    id: "mixed", revision: 1, status: "draft", title: persian, summary: english, body, updatedAt: "2026-12-17",
  } }));
  await page.goto(locale + "/dashboard/blogs/mixed/edit");
  const editor = page.locator(".ProseMirror");
  await expect(editor).toBeVisible({ timeout: 15000 });
  return editor;
}

test("block directions follow prose, links and mixed list items without changing source", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const editor = await open(page, source, "");
  const directions = await editor.locator(":scope > *").evaluateAll(nodes => nodes.map(node => node.getAttribute("dir")));
  expect(directions).toEqual(["rtl", "rtl", "ltr", "ltr", "ltr", "rtl", "rtl", "ltr", "auto"]);
  expect(await editor.locator("li").evaluateAll(nodes => nodes.map(n => n.dir))).toEqual(["rtl", "ltr", "ltr", "rtl"]);
  await expect(editor.locator("blockquote code")).toHaveCSS("direction", "ltr");
  await expect(editor.locator("blockquote")).toHaveCSS("border-right-width", "3px");
  for (const side of ["left", "right"]) {
    await expect(editor.locator("ul")).not.toHaveCSS("padding-" + side, "0px");
  }
  await expect(page.getByLabel("عنوان", { exact: true })).toHaveAttribute("dir", "rtl");
  await expect(page.locator('[name="body"]')).toHaveValue(source);
  await page.getByRole("button", { name: "پیوند", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "نشانی" })).toHaveAttribute("dir", "ltr");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.keyboard.press("Escape");
  await expect(editor).toBeFocused();
  await expect(page.getByRole("button", { name: "ذخیرهٔ پیش‌نویس" })).toBeEnabled();
});

test("toolbar keeps selection, history and focus through theme and link dialogs", async ({ page }) => {
  const editor = await open(page, persian);
  const toolbar = page.getByRole("toolbar", { name: "Formatting" });
  const button = (name: string) => toolbar.getByRole("button", { name, exact: true });
  await expect(toolbar).toBeVisible();
  await editor.click();
  await page.keyboard.press("Control+a");
  await button("Bold").click();
  await expect(editor.locator("strong")).toHaveText(persian);
  await expect(button("Bold")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Appearance" }).click();
  await button("Undo").click();
  await expect(editor.locator("strong")).toHaveCount(0);
  await button("Redo").click();
  await expect(editor.locator("strong")).toHaveText(persian);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCount(1);
  const url = dialog.getByLabel("URL");
  await url.fill("javascript:alert(1)");
  await dialog.getByRole("button", { name: "Apply link" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await url.fill("https://example.org/docs");
  await url.press("Enter");
  await expect(editor.locator("a")).toHaveText(persian);
  await expect(editor.locator("a")).toHaveAttribute("href", "https://example.org/docs");
  await expect(editor).toBeFocused();
  await button("Link").click();
  await dialog.getByRole("button", { name: "Remove link" }).click();
  await expect(editor.locator("a")).toHaveCount(0);
  await button("Bold").focus();
  await page.keyboard.press("ArrowRight");
  await expect(button("Italic")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(editor.locator("em")).toHaveText(persian);
});

test("composition, undo, paste and a locale switch preserve logical positions", async ({ page, context }) => {
  const editor = await open(page, "app");
  await editor.click();
  await page.keyboard.press("End");
  const cdp = await context.newCDPSession(page);
  const word = " می‌نویسم";
  await cdp.send("Input.imeSetComposition", { text: word, selectionStart: word.length, selectionEnd: word.length });
  await cdp.send("Input.insertText", { text: word });
  await expect(editor.locator("p")).toHaveText("app" + word);
  await expect(editor.locator("p")).toHaveAttribute("dir", "rtl");
  await page.keyboard.press("Control+z");
  await expect(editor.locator("p")).toHaveAttribute("dir", "ltr");
  await page.keyboard.press("Control+Shift+z");
  await expect(editor.locator("p")).toHaveText("app" + word);
  await page.keyboard.press("Control+a");
  await editor.evaluate((el, text) => {
    const data = new DataTransfer();
    data.setData("text/plain", text);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, persian);
  await expect(editor.locator("p")).toHaveText(persian);
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("Control+Shift+ArrowRight");
  const selected = await page.evaluate(() => window.getSelection()?.toString());
  expect(selected).toBeTruthy();
  await page.getByRole("button", { name: "Switch language to Persian" }).click();
  await expect(page.getByRole("toolbar", { name: "قالب‌بندی" })).toBeVisible();
  await expect(editor.locator("p")).toHaveText(persian);
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(selected);
  await expect(page.getByRole("button", { name: "پررنگ", exact: true })).toBeVisible();
});

test("block controls format the current paragraph without losing mixed text", async ({ page }) => {
  const editor = await open(page, persian);
  await editor.click();
  const click = (name: string) => page.getByRole("toolbar").getByRole("button", { name, exact: true }).click();
  for (const [name, tag] of [
    ["Heading 2", "h2"], ["Heading 3", "h3"], ["Paragraph", "p"],
    ["Quote", "blockquote"], ["Bulleted list", "ul"], ["Numbered list", "ol"], ["Code block", "pre"],
  ]) {
    await click(name);
    await expect(editor.locator(tag)).toHaveText(persian);
    await expect(editor.locator(tag)).toHaveAttribute("dir", tag === "pre" ? "ltr" : "rtl");
    if (["ul", "ol", "blockquote"].includes(tag)) await click(name);
  }
  await click("Paragraph");
  await page.keyboard.press("Control+a");
  await click("Inline code");
  await expect(editor.locator("code")).toHaveAttribute("dir", "ltr");
});

test("mobile draft preserves Persian punctuation, half-spaces and line breaks on reopen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(await page.request.post("/api/auth/login", {
    data: { email: "maker@vhouse.local", password: "VHouse-demo-2026" },
  })).toBeOK();
  await page.goto("/en/dashboard/blogs/new");
  await page.getByLabel("Title", { exact: true }).fill(persian);
  await page.getByLabel("Summary", { exact: true }).fill(english);
  const editor = page.locator(".ProseMirror");
  await editor.focus();
  await page.keyboard.insertText(persian);
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("خط نخست");
  await page.getByRole("button", { name: "Line break" }).click();
  await page.keyboard.insertText("خط دوم");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/edit$/);
  await page.reload();
  await expect(editor.locator("p").first()).toHaveText(persian);
  await expect(editor.locator("p").last()).toHaveText("خط نخست\nخط دوم", { useInnerText: true });
  await expect(editor.locator("br")).toHaveCount(1);
});

test("a second break in the middle of Persian text preserves both sides", async ({ page }) => {
  const editor = await open(page, "سلام");
  const p = editor.locator("p");
  await p.click();
  const caret = (offset: number) => p.evaluate((node, pos) => window.getSelection()!.collapse(node.firstChild, pos), offset);
  await caret(4);
  await page.keyboard.press("Shift+Enter");
  await caret(2);
  await page.getByRole("button", { name: "Line break" }).click();
  await expect(p).toHaveText("سلام");
  expect(await p.evaluate(node => node.firstChild?.textContent)).toBe("سل");
});

test("code conversion retains newlines and quote toggle keeps the nested list", async ({ page }) => {
  const editor = await open(page, "اول\nدوم\n\n> - متن");
  await editor.locator("p").first().click();
  await page.getByRole("button", { name: "Code block" }).click();
  await expect(editor.locator("pre")).toHaveText(/اول\nدوم/);
  await page.getByRole("button", { name: "Paragraph", exact: true }).click();
  await expect(editor.locator("p").first().locator("br")).toHaveCount(1);
  await editor.locator("li").click();
  await page.getByRole("button", { name: "Quote", exact: true }).click();
  await expect(editor.locator(":scope > ul li")).toHaveText("متن");
});

test("list shortcut separates paragraphs and link editing preserves titles", async ({ page }) => {
  const editor = await open(page, 'متن [پیوند](https://example.org "یادداشت")\n\nEnglish');
  await editor.locator("a").click();
  await page.keyboard.press("Control+k");
  await page.getByRole("button", { name: "Apply link" }).click();
  await expect(editor.locator("a")).toHaveAttribute("title", "یادداشت");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+Alt+8");
  await expect(editor.locator("ul li")).toHaveCount(2);
});

test("language switches restore a trailing paragraph and the active title range", async ({ page }) => {
  const editor = await open(page, "hello");
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Switch language to Persian" }).click();
  await expect(page.getByRole("toolbar", { name: "قالب‌بندی" })).toBeVisible();
  await expect(editor.locator("p")).toHaveCount(2);
  await page.keyboard.insertText("سلام");
  await expect(editor.locator("p").last()).toHaveText("سلام");
  const title = page.locator("input[name=title]");
  await title.focus();
  await title.evaluate((element: HTMLInputElement) => element.setSelectionRange(2, 6));
  await page.getByRole("button", { name: "تغییر زبان به انگلیسی" }).click();
  await expect(page.getByRole("toolbar", { name: "Formatting" })).toBeVisible();
  await expect(title).toBeFocused();
  expect(await title.evaluate((element: HTMLInputElement) => [element.selectionStart, element.selectionEnd])).toEqual([2, 6]);
});
