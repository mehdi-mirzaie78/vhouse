import React from 'react';
import Markdown from 'react-markdown';

// Keep this independent of browser APIs so article content renders on the server.
export function ArticleMarkdown({ body }: { body: string }) {
  return <Markdown skipHtml disallowedElements={['img', 'iframe', 'script']} components={{
    a: ({ children, href }) => <a href={href} rel="noopener noreferrer">{children}</a>,
  }}>{body}</Markdown>;
}
