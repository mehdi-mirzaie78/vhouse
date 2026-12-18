import { parseBlogMarkdown, prepareBlog } from "./blog-markdown";

export const maxMarkdownLength = 12_000;
export const maxMarkdownFileBytes = 48 * 1024;

export function looksLikeMarkdown(value: string) {
  if (value.length > maxMarkdownLength) return true;
  try {
    return parseBlogMarkdown(value).children.some(block =>
      block.type !== "paragraph" || block.children.some(child => child.type !== "text"));
  } catch {
    return true;
  }
}

export function importableMarkdown(value: string) {
  if (!value.trim() || value.length > maxMarkdownLength) return false;
  try {
    return prepareBlog(parseBlogMarkdown(value));
  } catch {
    return false;
  }
}

export function readUtf8Markdown(bytes: Uint8Array) {
  if (bytes.byteLength > maxMarkdownFileBytes) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}
