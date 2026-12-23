import { cache } from "react";
import { collections, entries, paths, type Collection } from "../../lib/collections";
import { isCurrentLaunchWeek } from "../../lib/launch-week";
import { getLocale, getTranslator } from "../../lib/locale-server";
import { publicList, siteUrl } from "../../lib/site";
import type { Maker, Project } from "../../lib/types";
import type { ToolSummary } from "../../lib/tools";
import Link from "../ui/locale-link";
import { ProjectCard } from "./shared";
import styles from "./feature.module.css";

const load = cache(async (path: Collection) => {
  const fa = await getLocale() === "fa";
  const labels = collections[path];
  const items = entries(path,
    path.startsWith("/projects/") || path === "/launches/weekly" ? await publicList<Project>("/projects") : [],
    path === "/tools/ai" ? await publicList<ToolSummary>("/tools") : [],
    path === "/builders/frontend" ? await publicList<Maker>("/makers") : []);
  return { fa, title: labels[fa ? 1 : 0], description: labels[fa ? 3 : 2], items };
});

export async function collectionMetadata(path: Collection) {
  const { title, description, items } = await load(path);
  return { title, description, alternates: { canonical: path }, robots: { index: !!items.length, follow: true },
    openGraph: { title, description, url: path } };
}

export async function CollectionPage({ path }: { path: Collection }) {
  const { title, description, items, fa } = await load(path);
  const t = await getTranslator();
  const first = items[0];
  const json = { "@context": "https://schema.org", "@type": "ItemList", name: title,
    itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, url: siteUrl(item.href) })) };
  return <section className={`shell ${styles.page}`}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json).replace(/</g, "\\u003c") }} />
    <header className={styles.heading}><div><h1>{title}</h1><p>{description}</p></div>
      <Link href="/submit" className="button primary">{t("Share a project")}</Link>
    </header>
    {path === "/launches/weekly" && first?.project && !isCurrentLaunchWeek(first.project.createdAt) && <h2>{t("Last week")}</h2>}
    {!items.length && <p>{t("No matching entries yet.")}</p>}
    <div className={styles.cards}>{items.map(item => item.project
      ? <ProjectCard key={item.href} project={item.project} />
      : <Link className={styles.panel} key={item.href} href={item.href}><h2 dir="auto">{item.name}</h2><p dir="auto">{item.text}</p></Link>)}</div>
    <h2>{t("Explore collections")}</h2>
    <nav className={styles.toolbar}>{paths.filter(p => p !== path).map(p => <Link className="button" key={p} href={p}>{collections[p][fa ? 1 : 0]}</Link>)}</nav>
  </section>;
}
