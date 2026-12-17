import type { Nodes, Root } from 'mdast';
import { textDirection } from './text-direction';

export function safeUrl(value: string) {
  if (!/^https?:\/\//i.test(value) || /[\u0000-\u001f\u007f\\]/.test(value)) return undefined;
  try {
    const url = new URL(value);
    if (url.hostname && !url.username && !url.password) return value;
  } catch {
    return undefined;
  }
}

export function prepareBlog(tree: Root) {
  let readable = false;

  // Count link labels as prose. Keep code out of the surrounding block's direction.
  function prepareBlock(node: Nodes, depth = 0): string | undefined {
    if (depth > 32) return undefined;
    switch (node.type) {
      case 'text':
      case 'inlineCode':
      case 'code':
        if (node.value.trim()) readable = true;
        return node.type === 'text' ? node.value : '';
      case 'break': return '';
      case 'definition': return safeUrl(node.url) ? '' : undefined;
      case 'link':
        if (!safeUrl(node.url)) return undefined;
        break;
      case 'heading':
        if (node.depth !== 2 && node.depth !== 3) return undefined;
        break;
      case 'root':
      case 'paragraph':
      case 'list':
      case 'listItem':
      case 'blockquote':
      case 'linkReference':
      case 'emphasis':
      case 'strong':
        break;
      default: return undefined;
    }

    let prose = '';
    for (const child of node.children) {
      const text = prepareBlock(child, depth + 1);
      if (text === undefined) return undefined;
      prose += text;
    }
    if (['paragraph', 'heading', 'list', 'listItem', 'blockquote'].includes(node.type)) {
      node.data = { hProperties: { dir: textDirection(prose) ?? 'auto' } };
    }
    return prose;
  }

  return prepareBlock(tree) !== undefined && readable;
}
