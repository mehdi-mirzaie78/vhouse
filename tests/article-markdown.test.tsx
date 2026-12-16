import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArticleMarkdown } from '../apps/web/components/hub/article-markdown';

test('article headings, paragraphs, lists and sources render as semantic HTML', () => {
  const html = renderToStaticMarkup(<ArticleMarkdown body={'## تغییرات اصلی\n\nتوضیح **مهم**\n\n- کاربرد اول\n- کاربرد دوم\n\n[منبع اصلی](https://example.org/release)'} />);
  assert.match(html, /<h2>تغییرات اصلی<\/h2>/);
  assert.match(html, /<strong>مهم<\/strong>/);
  assert.match(html, /<ul>/);
  assert.match(html, /href="https:\/\/example.org\/release"/);
  assert.doesNotMatch(html, /\[منبع اصلی\]/);
});

test('untrusted article content cannot inject HTML, executable links or images', () => {
  const html = renderToStaticMarkup(<ArticleMarkdown body={'<script>alert(1)</script>\n\n[unsafe](javascript:alert%281%29)\n\n![image](https://tracking.example/pixel)\n\n<iframe src="https://evil.example"></iframe>'} />);
  assert.doesNotMatch(html, /<script|<iframe|<img|javascript:|tracking\.example|evil\.example/);
});
