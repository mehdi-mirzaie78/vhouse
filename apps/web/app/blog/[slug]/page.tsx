import type { Metadata } from 'next';
import Link from 'next/link';
import { ArticlePage } from '../../../components/hub/hub';
import { ArticleBody } from '../../../components/hub/article-body';
import { Page } from '../../../components/feature/shared';
import { getBlogArticle } from '../../../lib/public-pages';
import { getTranslator } from '../../../lib/locale-server';
import { textDirection } from '../../../lib/text-direction';

type Props = { params: Promise<{ slug: string }> };
const articleUrl = (slug: string) => new URL(`/blog/${encodeURIComponent(slug)}`,
  process.env.APP_ORIGIN || 'https://vhouse.org').toString();

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await getBlogArticle((await params).slug);
  if (!article) return {};
  const url = articleUrl(article.slug);
  return {
    title: article.title, description: article.summary,
    alternates: { canonical: url },
    openGraph: { type: 'article', title: article.title, description: article.summary, url,
      publishedTime: article.createdAt, modifiedTime: article.updatedAt },
    twitter: { card: 'summary', title: article.title, description: article.summary },
  };
}

export default async function BlogPost({ params }: Props) {
  const { slug } = await params;
  const article = await getBlogArticle(slug);
  // Preserve the existing interactive retry and subscription behavior.
  if (!article || article.locked || !article.body) return <ArticlePage slug={slug} />;
  const t = await getTranslator();
  const schema = {
    '@context': 'https://schema.org', '@type': 'BlogPosting',
    headline: article.title, description: article.summary, url: articleUrl(article.slug),
    mainEntityOfPage: articleUrl(article.slug),
    datePublished: article.createdAt, dateModified: article.updatedAt,
    inLanguage: textDirection(article.body) === 'rtl' ? 'fa' : 'en',
    ...(article.author ? { author: { '@type': 'Person', name: article.author.name } } : {}),
  };
  return <Page narrow title={article.title} description={<span dir="auto">{article.summary}</span>}>
    <Link href="/blog">{t('Blog')}</Link>
    {article.author && <p dir="auto">{article.author.name}</p>}
    <ArticleBody body={article.body} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }} />
  </Page>;
}
