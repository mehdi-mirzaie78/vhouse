import { ArticleMarkdown } from './article-markdown';
import { textDirection } from '../../lib/text-direction';
import styles from './article-body.module.css';

export function ArticleBody({ body }: { body: string }) {
  return <article className={styles.article} dir={textDirection(body)}>
    <ArticleMarkdown body={body} />
  </article>;
}
