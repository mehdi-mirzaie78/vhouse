import { getLocale, getTranslator } from "../../lib/locale-server";
import { directoryFormats, numeric, text, type DirectoryEntry } from "../../lib/ai-directory";
import styles from "./directory.module.css";

export async function NewsList({ items }: { items: DirectoryEntry[] }) {
  const [t, locale] = await Promise.all([getTranslator(), getLocale()]);
  const format = directoryFormats(locale);
  return (
    <ul className={styles.news}>
      {items.map((item) => {
        const points = numeric(item.data.points);
        const discussion = text(item.data.discussion);
        return (
          <li key={item.slug}>
            <a href={item.url} target="_blank" rel="noopener noreferrer" dir="auto" lang="en">{item.name}</a>
            <p>
              <span data-source={item.category}>{item.company}</span>
              {item.category === "hackernews" && <span dir="ltr">{text(item.data.host)}</span>}
              {item.publishedAt && <time dateTime={item.publishedAt}>{format.ago(item.publishedAt)}</time>}
              {points !== null && discussion && (
                <a href={discussion} target="_blank" rel="noopener noreferrer">
                  {t("{points} points, {comments} comments", { points: format.number(points), comments: format.number(numeric(item.data.comments) ?? 0) })}
                </a>
              )}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
