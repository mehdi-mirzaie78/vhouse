import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { validBlogMarkdown } from '../apps/api/src/blog-markdown';
import { ArticleMarkdown } from '../apps/web/components/hub/article-markdown';

const render = (body: string) => renderToStaticMarkup(<ArticleMarkdown body={body} />);

test('blog Markdown keeps each block in its own direction and renders references', () => {
  const body = [
    '## تغییرات اصلی',
    'vhouse برای برنامه‌نویسان فارسی‌زبان **مفید** است، نسخهٔ ۲.۰!',
    '### English title',
    'An English paragraph with *فارسی*.',
    '- گزینهٔ یک\n- English item',
    '1. One\n2. Two',
    '> [منبع][source]',
    '[source]: https://example.org/long-english-source',
  ].join('\n\n');
  assert.ok(validBlogMarkdown(body));
  const html = render(body);
  assert.match(html, /<h2 dir="rtl">تغییرات اصلی<\/h2>/);
  assert.match(html, /<p dir="rtl">vhouse .*<strong>مفید<\/strong>/);
  assert.match(html, /<h3 dir="ltr">English title/);
  assert.match(html, /<p dir="ltr">An English paragraph with <em>فارسی/);
  assert.match(html, /<li dir="rtl">گزینهٔ یک/);
  assert.match(html, /<li dir="ltr">English item/);
  assert.match(html, /<ol dir="ltr">/);
  assert.match(html, /<blockquote dir="rtl">/);
  assert.match(html, /href="https:\/\/example.org\/long-english-source"/);
  assert.match(html, /rel="noopener noreferrer"/);
});

test('plain lines, escaped punctuation, code and mixed scripts remain readable', () => {
  const body = [
    'خط نخست\nخط دوم  \nخط سوم', '\\## Notes', 'a < b',
    'دستور `npm install a-long-package-name` را بنویسید.',
    '```js\nconst text = "<b>سلام</b>";\n```',
  ].join('\n\n');
  assert.ok(validBlogMarkdown(body));
  const html = render(body);
  assert.equal(html.match(/<br\/>/g)?.length, 2);
  assert.match(html, /## Notes/);
  assert.match(html, /a &lt; b/);
  assert.match(html, /<p dir="rtl">دستور <code dir="ltr">npm install/);
  assert.match(html, /<pre dir="ltr"><code dir="ltr">const text = .*&lt;b&gt;سلام/);
});

test('unsafe and unsupported sources fail validation and legacy rows render as escaped text', () => {
  for (const body of [
    '<script>example</script>', '<iframe></iframe>', '<b onclick="example">Bold</b>',
    '![remote](https://example.org/image)', '# Reserved title', '----',
    '[x](javascript:example)', '[x](javascript&#58;example)', '[x](//example.org)',
    '[x](https://user:pass@example.org)', '[x](https://example.org/&#9;example)',
    '[x][id]\n\n[id]: data:text/plain,example', 'Safe text\n\n[unused]: file:///example',
    '> '.repeat(40) + 'nested', '##', '>', '[source]: https://example.org', '   ',
  ]) {
    assert.equal(validBlogMarkdown(body), false, body);
    assert.equal(render(body), renderToStaticMarkup(<>{body}</>), body);
  }
});
