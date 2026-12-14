import type { Nodes } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';

function validDestination(value: string) {
  if (!/^https?:\/\//i.test(value) || /[\u0000-\u001f\u007f\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

// Inspect the decoded Markdown tree, then store the original source without reformatting it.
export function validBlogMarkdown(body: string): boolean {
  let readable = false;
  function supported(node: Nodes, depth: number): boolean {
    if (depth > 32) return false;
    switch (node.type) {
      case 'text':
      case 'code':
      case 'inlineCode':
        if (node.value.trim()) readable = true;
        return true;
      case 'break':
        return true;
      case 'definition':
        return validDestination(node.url);
      case 'link':
        if (!validDestination(node.url)) return false;
        break;
      case 'heading':
        if (node.depth !== 2 && node.depth !== 3) return false;
        break;
      case 'root':
      case 'paragraph':
      case 'strong':
      case 'emphasis':
      case 'list':
      case 'listItem':
      case 'blockquote':
      case 'linkReference': // Every definition is checked, including unused ones.
        break;
      default:
        return false;
    }
    return node.children.every(child => supported(child, depth + 1));
  }

  try {
    return supported(fromMarkdown(body), 0) && readable;
  } catch {
    return false;
  }
}
