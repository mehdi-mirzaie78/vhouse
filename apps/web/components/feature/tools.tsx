"use client";

import { FilterSelect } from "../ui/select";
import { useFormats, useTranslator } from "../ui/locale-provider";
import { LoadingIndicator } from "../ui/loading-indicator";
import { ArrowUpRight, Bot, Check, Code, GitPullRequest, Heart, Puzzle, Sparkles, Terminal, Wrench, type LucideIcon } from "lucide-react";
import Link from "../ui/locale-link";
import { useState, type FormEvent } from "react";
import { api, ApiError } from "../../lib/api";
import { textDirection } from "../../lib/text-direction";
import {
  iranAnswers, iranFields, toolCategories, toolPricing, toolSorts, toolTags,
  type IranAnswer, type Tool, type ToolCategory, type ToolPricing, type ToolSort, type ToolSummary, type ToolTag,
  type ToolVoteResult, type ToolsPage, type ToolViewer,
} from "../../lib/tools";
import { type Maker } from "../../lib/types";
import { Back, isApiStatus, LoadError, Status, useResource } from "./shared";
import { brandIconFor } from "./ai-stack";
import feature from "./feature.module.css";
import styles from "./tools.module.css";

type IranField = (typeof iranFields)[number][0];

const categoryIcons: Record<ToolCategory, LucideIcon> = {
  ide: Code,
  ide_plugin: Puzzle,
  cli: Terminal,
  app_builder: Sparkles,
  agent: Bot,
  code_review: GitPullRequest,
  other: Wrench,
};
const categoryKeys = Object.keys(toolCategories) as ToolCategory[];
const tagKeys = Object.keys(toolTags) as ToolTag[];
const pricingKeys = Object.keys(toolPricing) as ToolPricing[];
const sortKeys = Object.keys(toolSorts) as ToolSort[];
const iranKeys = Object.keys(iranAnswers) as IranAnswer[];

const toolHref = (slug: string) => `/tools/${encodeURIComponent(slug)}`;

function ToolMark({ tool }: { tool: Pick<ToolSummary, "name" | "catalogId" | "category"> }) {
  // Brand marks come from the AI catalog matching; other tools fall back to their category icon.
  const Brand = brandIconFor({ id: tool.catalogId ?? "", name: tool.name });
  const Icon = Brand ?? categoryIcons[tool.category];
  return <span className={styles.mark} aria-hidden><Icon size={20} /></span>;
}

function CategoryLabel({ category }: { category: ToolCategory }) {
  const t = useTranslator();
  const Icon = categoryIcons[category];
  return <span className={styles.category} data-category={category}><Icon size={15} aria-hidden />{t(toolCategories[category])}</span>;
}

function ToolTags({ tool }: { tool: ToolSummary }) {
  const t = useTranslator();
  return (
    <ul className={styles.tags} aria-label={t("Tags")}>
      <li className={styles.pricing} data-pricing={tool.pricing}>{t(toolPricing[tool.pricing])}</li>
      {tool.tags.map((tag) => <li key={tag} className={styles.tag}>{t(toolTags[tag])}</li>)}
    </ul>
  );
}

// Only confirmed "yes" answers appear as badges; unknown and no stay out of the card.
function IranBadges({ tool }: { tool: ToolSummary }) {
  const t = useTranslator();
  const confirmed = iranFields.filter(([field]) => tool[field] === "yes");
  if (!confirmed.length) return null;
  return (
    <ul className={styles.badges} aria-label={t("Available in Iran")}>
      {confirmed.map(([field, label]) => <li key={field}><Check size={13} aria-hidden />{t(label)}</li>)}
    </ul>
  );
}

function UsedBy({ count }: { count: number }) {
  const t = useTranslator();
  const { formatNumber } = useFormats();
  if (count === 0) return <span className={styles.usedBy}>{t("Not used by any project yet")}</span>;
  return (
    <span className={styles.usedBy}>
      {count === 1 ? t("Used by 1 project") : t("Used by {count} projects", { count: formatNumber(count) })}
    </span>
  );
}

function ToolVote({ tool, session, onVote }: {
  tool: ToolSummary;
  session: Maker | null | undefined;
  onVote: (result: ToolVoteResult) => void;
}) {
  const { formatNumber } = useFormats();
  const t = useTranslator();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const login = `/login?next=${encodeURIComponent(toolHref(tool.slug))}`;
  const contents = <><Heart size={18} aria-hidden /><span aria-hidden>{formatNumber(tool.votes)}</span></>;
  const count = `${formatNumber(tool.votes)} ${t(tool.votes === 1 ? "vote" : "votes")}`;

  async function vote() {
    setPending(true);
    setError("");
    try {
      onVote(await api<ToolVoteResult>(`${toolHref(tool.slug)}/vote`, {
        method: "PUT",
        body: JSON.stringify({ voted: !tool.voted }),
      }));
    } catch (error) {
      if (isApiStatus(error, 401)) setExpired(true);
      else setError(t("Could not save your vote. Try again."));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={styles.voteBox}>
      {session === null || expired ? (
        <Link className={styles.heart} href={login} aria-label={t("Sign in to vote for {name}. {count}", { name: tool.name, count })}>{contents}</Link>
      ) : (
        <button className={styles.heart} type="button" onClick={vote} disabled={pending || !session}
          aria-pressed={tool.voted} aria-label={t("Vote for {name}. {count}", { name: tool.name, count })}>{contents}</button>
      )}
      {error && <span className={styles.voteError} role="alert">{error}</span>}
    </div>
  );
}

function ToolFeed({ query, category, tag, sort, session, onClear }: {
  query: string;
  category: ToolCategory | "";
  tag: ToolTag | "";
  sort: ToolSort;
  session: Maker | null | undefined;
  onClear: () => void;
}) {
  const t = useTranslator();
  const params = new URLSearchParams({ sort });
  if (query) params.set("q", query);
  if (category) params.set("category", category);
  if (tag) params.set("tag", tag);
  const [attempt, setAttempt] = useState(0);
  const resource = useResource<ToolsPage>(`/tools?${params}`, attempt);
  const [votes, setVotes] = useState<Record<string, ToolVoteResult>>({});

  if (resource.error) return <LoadError onRetry={() => setAttempt((value) => value + 1)}>{t("Could not load tools.")}</LoadError>;
  if (!resource.data) return <LoadingIndicator label={t("Loading tools…")} />;

  const items = resource.data.items.map((tool) => ({ ...tool, ...votes[tool.slug] }));
  // Keep "most votes" in order after a vote changes a count; the other sorts come from the API.
  if (sort === "top") items.sort((a, b) => b.votes - a.votes || b.createdAt.localeCompare(a.createdAt));
  // An empty directory needs its first submission, not a hint to clear filters nobody set.
  if (!items.length && !query && !category && !tag) return (
    <div className={styles.empty}>
      <Wrench size={26} aria-hidden />
      <h2>{t("No tools listed yet.")}</h2>
      <p>{t("Know a tool builders should try? Submit it. Editors review new tools before they appear here.")}</p>
      <Link className="button primary" href="/tools/new">{t("Submit the first tool")} <ArrowUpRight size={16} aria-hidden /></Link>
    </div>
  );
  if (!items.length) return (
    <div className={styles.empty}>
      <Wrench size={26} aria-hidden />
      <h2>{t("No tools match these filters.")}</h2>
      <p>{t("Try another search, or clear the filters to see every approved tool.")}</p>
      <button className="button" type="button" onClick={onClear}>{t("Clear filters")}</button>
    </div>
  );

  return (
    <ul className={styles.feed} aria-label={t("Approved tools")}>
      {items.map((tool) => (
        <li key={tool.slug} className={styles.card}>
          <article>
            <div className={styles.cardHeader}>
              <ToolMark tool={tool} />
              <div className={styles.cardTitle}>
                <CategoryLabel category={tool.category} />
                <h2 dir="auto"><Link href={toolHref(tool.slug)}>{tool.name}</Link></h2>
                <p className={styles.tagline} dir="auto">{tool.tagline}</p>
              </div>
            </div>
            <ToolTags tool={tool} />
            <IranBadges tool={tool} />
            <div className={styles.cardFooter}>
              <UsedBy count={tool.usedBy} />
              <ToolVote tool={tool} session={session} onVote={(result) => setVotes((current) => ({ ...current, [tool.slug]: result }))} />
            </div>
          </article>
        </li>
      ))}
    </ul>
  );
}

export function ToolsBoard() {
  const t = useTranslator();
  const session = useResource<ToolViewer>("/auth/me");
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ToolCategory | "">("");
  const [tag, setTag] = useState<ToolTag | "">("");
  const [sort, setSort] = useState<ToolSort>("top");
  const categoryOptions: readonly (readonly [string, string])[] = [
    ["", t("All categories")],
    ...categoryKeys.map((key) => [key, t(toolCategories[key])] as const),
  ];
  const sortOptions: readonly (readonly [string, string])[] = sortKeys.map((key) => [key, t(toolSorts[key])] as const);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery(draft.trim());
  }

  function clearFilters() {
    setDraft("");
    setQuery("");
    setCategory("");
    setTag("");
  }

  return (
    <div className={`shell ${styles.shell}`}>
      <header className={styles.banner}>
        <div>
          <h1>{t("Tools")}</h1>
          <p>{t("Find the AI and vibe-coding tools builders use. See what works from Iran, what it costs, and which projects were built with it.")}</p>
        </div>
        <div className={styles.bannerActions}>
          <Link className="button primary" href="/tools/new">{t("Submit a tool")} <ArrowUpRight size={16} aria-hidden /></Link>
        </div>
      </header>
      <form className={styles.search} role="search" onSubmit={search}>
        <label>{t("Search tools")}
          <input type="search" name="q" value={draft} maxLength={80} placeholder={t("Name or description")}
            onChange={(event) => setDraft(event.target.value)} />
        </label>
        <button className="button" type="submit">{t("Search")}</button>
      </form>
      <div className={styles.controls}>
        <div className={styles.filters} role="group" aria-label={t("Filter tools by tag")}>
          <button type="button" aria-pressed={tag === ""} onClick={() => setTag("")}>{t("All tags")}</button>
          {tagKeys.map((key) => (
            <button key={key} type="button" aria-pressed={tag === key} onClick={() => setTag(key)}>{t(toolTags[key])}</button>
          ))}
        </div>
        <div className={styles.selects}>
          <FilterSelect label={t("Category")} value={category} onChange={(next) => setCategory(next as ToolCategory | "")} options={categoryOptions} />
          <FilterSelect label={t("Sort by")} value={sort} onChange={(next) => setSort(next as ToolSort)} options={sortOptions} />
        </div>
      </div>
      {session.error ? <Status error>{t("Could not load your account. Refresh to vote.")}</Status> : null}
      <ToolFeed key={`${query}:${category}:${tag}:${sort}`} query={query} category={category} tag={tag} sort={sort}
        session={session.data} onClear={clearFilters} />
    </div>
  );
}

export function ToolDetail({ slug, initialTool }: { slug: string; initialTool: Tool | null }) {
  const t = useTranslator();
  const { formatNumber } = useFormats();
  const session = useResource<ToolViewer>("/auth/me");
  const resource = useResource<Tool>(initialTool ? null : toolHref(slug));
  const entry = resource.data ?? initialTool;
  const [vote, setVote] = useState<ToolVoteResult>();

  return (
    <div className={`shell ${styles.shell} ${styles.narrow}`}>
      <Back href="/tools">{t("All tools")}</Back>
      {resource.error ? <Status error>{isApiStatus(resource.error, 404) ? t("Tool not found.") : t("Could not load this tool.")}</Status> :
        !entry ? <LoadingIndicator label={t("Loading tool…")} /> : (
          <>
            <header className={styles.entryHeader}>
              <div className={styles.cardHeader}>
                <ToolMark tool={entry} />
                <CategoryLabel category={entry.category} />
              </div>
              <h1 dir="auto">{entry.name}</h1>
              <p dir="auto">{entry.tagline}</p>
              {entry.status !== "approved" && (
                <Status>{entry.status === "pending"
                  ? t("Waiting for review. Only you and editors can see this tool until it is approved.")
                  : t("This tool was not approved. Only you and editors can see it.")}</Status>
              )}
              <div className={styles.cardFooter}>
                <div className={styles.entryActions}>
                  <a className="button primary" href={entry.website} target="_blank" rel="noopener noreferrer">
                    {t("Visit website")} <ArrowUpRight size={16} aria-hidden />
                  </a>
                  <UsedBy count={entry.usedBy} />
                </div>
                <ToolVote tool={{ ...entry, ...vote }} session={session.data} onVote={setVote} />
              </div>
              {session.error ? <Status error>{t("Could not load your account. Refresh to vote.")}</Status> : null}
            </header>
            <section className={styles.entrySection} aria-labelledby="tool-about">
              <h2 id="tool-about">{t("About")}</h2>
              <p dir={textDirection(entry.description)}>{entry.description}</p>
            </section>
            <section className={styles.entrySection} aria-labelledby="tool-pricing">
              <h2 id="tool-pricing">{t("Pricing")}</h2>
              <p>{t(toolPricing[entry.pricing])}</p>
              <ToolTags tool={entry} />
            </section>
            <section className={styles.entrySection} aria-labelledby="tool-iran">
              <h2 id="tool-iran">{t("Access from Iran")}</h2>
              <dl className={styles.facts}>
                {iranFields.map(([field, label]) => (
                  <div key={field}>
                    <dt>{t(label)}</dt>
                    <dd data-answer={entry[field]}>{t(iranAnswers[entry[field]])}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className={styles.entrySection} aria-labelledby="tool-projects">
              <h2 id="tool-projects">{t("Projects built with this tool")}</h2>
              {entry.projects.length ? (
                <ul className={styles.projectGrid}>
                  {entry.projects.map((project) => (
                    <li key={project.slug}>
                      <Link href={`/projects/${encodeURIComponent(project.slug)}`}>
                        <strong dir="auto">{project.name}</strong>
                        <span dir="auto">{project.tagline}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className={styles.credit}>{t("No projects list this tool yet.")}</p>}
              {entry.usedBy > entry.projects.length && (
                <p className={styles.credit}>
                  {t("Showing {shown} of {count} projects", { shown: formatNumber(entry.projects.length), count: formatNumber(entry.usedBy) })}
                </p>
              )}
            </section>
          </>
        )}
    </div>
  );
}

export function ToolComposer() {
  const t = useTranslator();
  const session = useResource<ToolViewer>("/auth/me");
  const catalog = useResource<{ harnesses: { id: string; name: string }[] }>("/catalog/ai-tools");
  const [category, setCategory] = useState<ToolCategory | "">("");
  const [pricing, setPricing] = useState<ToolPricing | "">("");
  const [iran, setIran] = useState<Record<IranField, IranAnswer>>({
    worksFromIran: "unknown",
    iranPayment: "unknown",
    persianSupport: "unknown",
  });
  const [catalogId, setCatalogId] = useState("");
  const [tags, setTags] = useState<ToolTag[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ message: string; slug?: string } | null>(null);
  const [submitted, setSubmitted] = useState<string | null>(null);

  const categoryOptions: readonly (readonly [string, string])[] = [
    ["", t("Select a category")],
    ...categoryKeys.map((key) => [key, t(toolCategories[key])] as const),
  ];
  const pricingOptions: readonly (readonly [string, string])[] = [
    ["", t("Select pricing")],
    ...pricingKeys.map((key) => [key, t(toolPricing[key])] as const),
  ];
  const iranOptions: readonly (readonly [string, string])[] = iranKeys.map((key) => [key, t(iranAnswers[key])] as const);
  const catalogOptions: readonly (readonly [string, string])[] = [
    ["", t("No catalog entry")],
    ...(catalog.data?.harnesses ?? []).map((item) => [item.id, item.name] as const),
  ];

  function toggleTag(tag: ToolTag, checked: boolean) {
    setTags((current) => checked ? [...current.filter((item) => item !== tag), tag] : current.filter((item) => item !== tag));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSending(true);
    setError(null);
    try {
      const { slug } = await api<{ slug: string; status: string }>("/tools", {
        method: "POST",
        body: JSON.stringify({ ...Object.fromEntries(form), tags }),
      });
      setSubmitted(slug);
    } catch (error) {
      if (isApiStatus(error, 401)) {
        setError({ message: t("Sign in again to submit a tool.") });
      } else if (error instanceof ApiError && error.status === 409) {
        const existing = (error.payload as { slug?: unknown } | null)?.slug;
        setError({
          message: t("This tool is already in the directory or waiting for review."),
          slug: typeof existing === "string" ? existing : undefined,
        });
      } else if (error instanceof ApiError && error.status === 400) {
        setError({ message: t("Check the required fields and make sure the website is a full web address.") });
      } else {
        setError({ message: t("Could not submit the tool. Try again.") });
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className={`shell ${styles.shell} ${styles.narrow}`}>
      <Back href="/tools">{t("All tools")}</Back>
      <header className={styles.entryHeader}>
        <h1>{t("Submit a tool")}</h1>
        <p>{t("Share a tool the community should know. An editor checks it before it appears in the directory.")}</p>
      </header>
      {session.error ? <Status error>{t("Could not load your account. Refresh the page.")}</Status> :
        session.data === undefined ? <Status>{t("Checking your account…")}</Status> :
          session.data === null ? <Link className="button primary" href="/login?next=%2Ftools%2Fnew">{t("Sign in to submit")}</Link> :
            submitted ? (
              <div className={styles.submitted} role="status">
                <h2>{t("Submitted for review")}</h2>
                <p>{t("Thanks. Your tool is waiting for an editor. It appears in the directory once it is approved.")}</p>
                <div className={styles.bannerActions}>
                  <Link className="button" href={toolHref(submitted)}>{t("View your submission")}</Link>
                  <Link className="button" href="/tools">{t("Back to tools")}</Link>
                </div>
              </div>
            ) : (
              <form className={`${feature.form} ${styles.editor}`} method="post" onSubmit={submit}>
                <fieldset>
                  <legend>{t("About the tool")}</legend>
                  <label>{t("Name")}<input name="name" dir="auto" minLength={2} maxLength={60} required /></label>
                  <label>{t("Tagline")}
                    <input name="tagline" dir="auto" minLength={8} maxLength={140} required aria-describedby="tool-tagline-hint" />
                  </label>
                  <small id="tool-tagline-hint">{t("One line that says what the tool does.")}</small>
                  <label>{t("Description")}
                    <textarea name="description" dir="auto" rows={5} minLength={20} maxLength={2000} required />
                  </label>
                  <label>{t("Website")}
                    <input name="website" type="url" dir="ltr" maxLength={2048} placeholder="https://" required />
                  </label>
                </fieldset>
                <fieldset>
                  <legend>{t("Classification")}</legend>
                  <label>{t("Category")}
                    <FilterSelect variant="field" label={t("Category")} name="category" required value={category}
                      onChange={(next) => setCategory(next as ToolCategory | "")} options={categoryOptions} />
                  </label>
                  <label>{t("Pricing")}
                    <FilterSelect variant="field" label={t("Pricing")} name="pricing" required value={pricing}
                      onChange={(next) => setPricing(next as ToolPricing | "")} options={pricingOptions} />
                  </label>
                  <div className={styles.checks} role="group" aria-labelledby="tool-tags-label">
                    <span id="tool-tags-label">{t("Tags")} <small>{t("Optional")}</small></span>
                    {tagKeys.map((key) => (
                      <label key={key} className={styles.check}>
                        <input type="checkbox" checked={tags.includes(key)} onChange={(event) => toggleTag(key, event.target.checked)} />
                        {t(toolTags[key])}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend>{t("Access from Iran")}</legend>
                  {iranFields.map(([field, label]) => (
                    <label key={field}>{t(label)}
                      <FilterSelect variant="field" label={t(label)} name={field} value={iran[field]}
                        onChange={(next) => setIran((current) => ({ ...current, [field]: next as IranAnswer }))} options={iranOptions} />
                    </label>
                  ))}
                  <label>{t("AI catalog entry")} <small>{t("Optional")}</small>
                    <FilterSelect variant="field" label={t("AI catalog entry")} name="catalogId" value={catalogId}
                      onChange={setCatalogId} options={catalogOptions} />
                  </label>
                  <small>{t("Link the tool to its AI catalog entry so projects that use it are counted.")}</small>
                </fieldset>
                {error && <Status error>{error.message}{error.slug && <> <Link href={toolHref(error.slug)}>{t("Open the existing entry")}</Link></>}</Status>}
                <button type="submit" className="button primary" disabled={sending}>{sending ? t("Submitting…") : t("Submit for review")}</button>
              </form>
            )}
    </div>
  );
}
