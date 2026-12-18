import { expect, test, type Page } from "@playwright/test";

async function open(page: Page, body = "") {
  await page.route("**/api/me/blogs/import", route => route.fulfill({ json: {
    id: "import", revision: 1, status: "draft", title: "Import", summary: "Markdown import test", body,
    createdAt: "2026-12-17", updatedAt: "2026-12-17",
  } }));
  await page.goto("/en/dashboard/blogs/import/edit");
  const editor = page.locator(".ProseMirror");
  await expect(editor).toBeVisible({ timeout: 15000 });
  return editor;
}

test("Markdown paste inserts editable GFM blocks in one undo step", async ({ page }) => {
  const editor = await open(page);
  await editor.focus();
  const markdown = ["## Imported", "**bold** and ~~removed~~", "- [x] done", "| A | B |\n| - | - |\n| 1 | 2 |"].join("\n\n");
  await editor.evaluate((element, text) => {
    const data = new DataTransfer();
    data.setData("text/plain", text);
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, markdown);
  await expect(editor.locator("h2")).toHaveText("Imported");
  await expect(editor.locator("strong")).toHaveText("bold");
  await expect(editor.locator("del")).toHaveText("removed");
  await expect(editor.locator(".milkdown-list-item-block .label.checked")).toHaveCount(1);
  await expect(editor.locator("th")).toHaveText(["A", "B"]);
  await expect(editor.locator("td")).toHaveText(["1", "2"]);
  await page.keyboard.press("Control+z");
  await expect(editor.locator("h2")).toHaveCount(0);
  await expect(editor.locator("strong")).toHaveCount(0);
});

test("UTF-8 Markdown files import through the same validated path", async ({ page }) => {
  const editor = await open(page, "Start");
  await page.getByLabel("Import Markdown file").setInputFiles({
    name: "draft.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("## File import\n\n- [ ] edit me", "utf8"),
  });
  await expect(editor.locator("h2")).toHaveText("File import");
  await expect(editor.locator(".milkdown-list-item-block .label.unchecked")).toHaveCount(1);
  await expect(page.getByRole("status")).toHaveText("Markdown imported.");

  await page.getByLabel("Import Markdown file").setInputFiles({
    name: "invalid.md",
    mimeType: "text/markdown",
    buffer: Buffer.from([0xc3, 0x28]),
  });
  await expect(page.getByRole("status")).toHaveText("Import failed. The draft text is unchanged.");
  await expect(editor.locator("h2")).toHaveText("File import");
});

test("an import that would push the complete draft over the limit leaves it unchanged", async ({ page }) => {
  const editor = await open(page, "x".repeat(11995));
  await page.getByLabel("Import Markdown file").setInputFiles({
    name: "more.md", mimeType: "text/markdown", buffer: Buffer.from("## Extra words"),
  });
  await expect(page.getByRole("status")).toHaveText("Import failed. The draft text is unchanged.");
  await expect(editor.locator("h2")).toHaveCount(0);
  await expect(page.locator('[name="body"]')).toHaveValue("x".repeat(11995));
});
