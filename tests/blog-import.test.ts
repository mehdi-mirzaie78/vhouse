import assert from "node:assert/strict";
import test from "node:test";
import { importableMarkdown, looksLikeMarkdown, readUtf8Markdown } from "../apps/web/lib/blog-import";

test("Markdown import recognizes Crepe syntax but leaves plain text literal", () => {
  assert.equal(looksLikeMarkdown("A plain sentence with a hyphen - and a hash # in prose."), false);
  for (const input of ["# Heading", "- [x] Done", "*italic*", "~~removed~~", "| A | B |\n| - | - |", "```ts\nconst value = 1\n```", "[Link](https://example.org)", "[Guide][doc]\n\n[doc]: https://example.org"]) {
    assert.equal(looksLikeMarkdown(input), true, input);
    assert.equal(importableMarkdown(input), true, input);
  }
});

test("Markdown import rejects raw HTML, remote images and oversized documents", () => {
  assert.equal(importableMarkdown("<script>alert(1)</script>"), false);
  assert.equal(importableMarkdown("![remote](https://example.org/image.png)"), false);
  assert.equal(importableMarkdown("# " + "a".repeat(12001)), false);
});

test("UTF-8 Markdown files decode strictly and remain bounded", () => {
  assert.equal(readUtf8Markdown(new Uint8Array([0x23, 0x20, 0x58])), "# X");
  assert.equal(readUtf8Markdown(new Uint8Array([0xc3, 0x28])), null);
  assert.equal(readUtf8Markdown(new Uint8Array(48 * 1024 + 1)), null);
});
