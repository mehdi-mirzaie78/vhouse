import type { Root } from 'mdast';
import React from 'react';
import Markdown, { type ExtraProps } from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import { prepareBlog, safeUrl } from '../../lib/blog-markdown';
import { ArticleCode } from './article-code';

const elements = ['p', 'h2', 'h3', 'strong', 'em', 'ol', 'ul', 'li', 'blockquote', 'pre', 'code', 'br', 'a'];

function prepareArticle() {
  return (tree: Root, file: { value: unknown }) => {
    // Preserve the entire source of unsupported legacy posts, including literal line breaks.
    if (!prepareBlog(tree)) {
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
