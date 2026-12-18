import type { Nodes, Root } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { gfm } from 'micromark-extension-gfm';
import { textDirection } from './text-direction';

const gfmExtensions = [gfm()];
const gfmMdastExtensions = [gfmFromMarkdown()];

export function safeUrl(value: string) {
  if (!/^https?:\/\//i.test(value) || /[\u0000-\u001f\u007f\\]/.test(value)) return undefined;
  try {
    const url = new URL(value);
    if (url.hostname && !url.username && !url.password) return value;
  } catch {
    return undefined;
  }
}

export function parseBlogMarkdown(source: string): Root {
  return fromMarkdown(source, { extensions: gfmExtensions, mdastExtensions: gfmMdastExtensions });
}

export function prepareBlog(tree: Root) {
  let readable = false;
  const definitions = new Map<string, string>();
  for (const node of tree.children) {
    if (node.type === 'definition') definitions.set(node.identifier, node.url);
  }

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
      case 'thematicBreak': return '';
      case 'definition': return safeUrl(node.url) ? '' : undefined;
      case 'link':
        if (!safeUrl(node.url)) return undefined;
        break;
      case 'linkReference': {
        const url = definitions.get(node.identifier);
        if (!url || !safeUrl(url)) return undefined;
        break;
      }
      case 'heading':
        if (node.depth < 1 || node.depth > 6) return undefined;
        break;
      case 'root':
      case 'paragraph':
      case 'list':
      case 'listItem':
      case 'blockquote':
      case 'emphasis':
      case 'strong':
      case 'delete':
      case 'table':
      case 'tableRow':
      case 'tableCell':
        break;
      default: return undefined;
    }

    let prose = '';
    for (const child of node.children) {
      const text = prepareBlock(child, depth + 1);
      if (text === undefined) return undefined;
      prose += text;
    }
    if (['paragraph', 'heading', 'list', 'listItem', 'blockquote', 'tableCell'].includes(node.type)) {
      node.data = { hProperties: { dir: textDirection(prose) ?? 'auto' } };
    }
    return prose;
  }

  return prepareBlock(tree) !== undefined && readable;
}
