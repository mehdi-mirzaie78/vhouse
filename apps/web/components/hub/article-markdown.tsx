import type { Nodes, Root } from 'mdast';
import React from 'react';
import Markdown, { type ExtraProps } from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import { textDirection } from '../../lib/text-direction';
import { ArticleCode } from './article-code';

const elements = ['p', 'h2', 'h3', 'strong', 'em', 'ol', 'ul', 'li', 'blockquote', 'pre', 'code', 'br', 'a'];

function safeUrl(value: string) {
  if (!/^https?:\/\//i.test(value) || /[\u0000-\u001f\u007f\\]/.test(value)) return undefined;
  try {
    const url = new URL(value);
    if (url.hostname && !url.username && !url.password) return value;
  } catch {
    return undefined;
  }
}

function prepareArticle() {
  return (tree: Root, file: { value: unknown }) => {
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

    // Preserve the entire source of unsupported legacy posts, including literal line breaks.
    if (prepareBlock(tree) === undefined || !readable) {
      tree.children = [{ type: 'text', value: String(file.value) }];
    } else {
      remarkBreaks()(tree);
    }
  };
}

function CodeBlock({ node, children }: React.PropsWithChildren<ExtraProps>) {
  const code = node?.children[0];
  if (code?.type !== 'element' || code.tagName !== 'code' || code.children[0]?.type !== 'text') {
    return <pre dir="ltr">{children}</pre>;
  }
  const classes = code.properties.className;
  const tag = Array.isArray(classes) ? String(classes[0]).replace(/^language-/, '') : '';
  // mdast-util-to-hast appends one newline to nonempty code blocks.
  const source = code.children[0].value.replace(/\n$/, '');
  return <ArticleCode key={source} source={source} tag={tag}/>;
}

export function ArticleMarkdown({ body }: { body: string }) {
  return (
    <Markdown skipHtml allowedElements={elements} remarkPlugins={[prepareArticle]} urlTransform={safeUrl}
      components={{
        a: ({ children, href, title }) => <a href={href} title={title} rel="noopener noreferrer">{children}</a>,
        pre: CodeBlock,
        code: ({ children }) => <code dir="ltr">{children}</code>,
      }}>
      {body}
    </Markdown>
  );
}
