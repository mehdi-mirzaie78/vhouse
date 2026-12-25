import { ArrowUpRight } from "lucide-react";
import Link from "../ui/locale-link";
import { getLocale, getTranslator } from "../../lib/locale-server";
import { directoryFormats, type DirectoryOverview } from "../../lib/ai-directory";
import { Board } from "./board";
import { NewsList } from "./news";
import { ToolRows } from "./parts";
import styles from "./directory.module.css";

export async function Highlights({ overview }: { overview: DirectoryOverview }) {
  const [t, locale] = await Promise.all([getTranslator(), getLocale()]);
  const { leaderboard, newest, news } = overview;
  if (!leaderboard?.items.length && !newest.length && !news.length) return null;
  return (
    <div className={styles.highlights}>
      {leaderboard?.month && leaderboard.items.length > 0 && (
        <section aria-labelledby="highlight-board">
          <header>
            <h2 id="highlight-board">{t("Top tools, {month}", { month: directoryFormats(locale).month(leaderboard.month) })}</h2>
            <Link href="/tools/leaderboard">{t("Full ranking")}<ArrowUpRight size={14} aria-hidden /></Link>
          </header>
          <Board items={leaderboard.items.slice(0, 7)} compact />
        </section>
      )}
      {newest.length > 0 && (
        <section aria-labelledby="highlight-new">
          <header>
            <h2 id="highlight-new">{t("Just added")}</h2>
            <Link href="/tools?sort=new">{t("See all")}<ArrowUpRight size={14} aria-hidden /></Link>
          </header>
          <ToolRows tools={newest.slice(0, 7)} />
        </section>
      )}
      {news.length > 0 && (
        <section aria-labelledby="highlight-news">
          <header>
            <h2 id="highlight-news">{t("Latest AI news")}</h2>
            <Link href="/tools/news">{t("See all")}<ArrowUpRight size={14} aria-hidden /></Link>
          </header>
          <NewsList items={news.slice(0, 5)} />
        </section>
      )}
    </div>
  );
}
