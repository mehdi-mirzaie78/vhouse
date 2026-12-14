"use client";

import { Activity, ArrowUpRight, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Hand, LayoutGrid, Maximize, Pause, Play, Search, Trophy, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getProjectLevel } from "../../lib/project-ranking";
import { projectOwners, projectScreens, stageLabels, type Project } from "../../lib/types";
import { LoadingIndicator } from "../ui/loading-indicator";
import { useFormats, useLocale, useTranslator } from "../ui/locale-provider";
import { MediaViewer } from "./media-viewer";
import { ProjectIcon } from "./project-icon";
import { LoadError, MakerAvatar, normalizeSearch, useResource, Vote } from "./shared";
import styles from "./explore.module.css";

export function Explore() {
  const t = useTranslator();
  const [attempt, retry] = useState(0);
  const { data, error } = useResource<Project[]>("/projects", attempt);
  const [active, setActive] = useState(0);
  const [hint, setHint] = useState(true);
  const reduced = useReducedMotion();
  const [autoplay, setAutoplay] = useState<boolean>();
  const [votes, setVotes] = useState<Record<string, Pick<Project, "votes" | "voted">>>({});
  const { formatNumber } = useFormats();
  const feed = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const projects = useMemo(() => {
    const term = normalizeSearch(query);
    return data?.filter((p) => !term || normalizeSearch([
      p.name, p.tagline, ...p.tags, ...projectOwners(p).flatMap((owner) => [owner.name, owner.handle]),
    ].join(" ")).includes(term)).sort((a, b) => projectScreens(b).length - projectScreens(a).length || b.votes - a.votes);
  }, [data, query]);

  function changeQuery(value: string) {
    setQuery(value);
    setActive(0);
  }

  function step(direction: number) {
    const el = feed.current;
    if (el) el.scrollTo({ top: (active + direction) * el.clientHeight, behavior: reduced ? "instant" : "smooth" });
  }

  return (
    <div className={styles.explore}>
      <header className={styles.header}>
        <Link href="/projects" aria-label={t("All projects")}><LayoutGrid size={21} /></Link>
        {searching ? <>
          <input autoFocus type="search" dir="auto" value={query} aria-label={t("Search products")}
            placeholder={t("Search by project, maker or technology")} onChange={(event) => changeQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") { changeQuery(""); setSearching(false); }
              if (event.key === "Enter") feed.current?.focus();
            }} />
          <button aria-label={t("Clear search")} onClick={() => { changeQuery(""); setSearching(false); }}><X size={20} /></button>
        </> : <h1>{t("Explore projects")}</h1>}
        {!!projects?.length && <span>{t("{index} of {total}", { index: formatNumber(active + 1), total: formatNumber(projects.length) })}</span>}
        {!searching && <button aria-label={t("Search products")} onClick={() => setSearching(true)}><Search size={21} /></button>}
        {!!projects?.length && <div className={styles.steps}>
          <button disabled={!active} aria-label={t("Previous project")} onClick={() => step(-1)}><ChevronUp /></button>
          <button disabled={active === projects.length - 1} aria-label={t("Next project")} onClick={() => step(1)}><ChevronDown /></button>
        </div>}
      </header>
      {error ? <LoadError onRetry={() => retry(attempt + 1)}>{t("Could not load projects.")}</LoadError>
        : !projects ? <LoadingIndicator label={t("Loading projects…")} />
        : !projects.length ? <p role="status">{t(query ? "No projects match these filters." : "No projects yet.")}</p>
        : <div ref={feed} key={query} className={styles.feed} tabIndex={0} role="region" aria-label={t("Explore projects")}
          onPointerDown={() => setHint(false)}
          onScroll={({ currentTarget: el }) => {
            const index = Math.round(el.scrollTop / el.clientHeight);
            if (index !== active && projects[index]) {
              if (el.contains(document.activeElement)) el.focus({ preventScroll: true });
              setActive(index);
              setHint(false);
            }
          }}
          onKeyDown={(event) => {
            if ((event.target as HTMLElement).closest("dialog")) return;
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            event.preventDefault();
            step(event.key === "ArrowUp" ? -1 : 1);
          }}>
          {projects.map((project, index) => (
            <article key={project.slug} inert={active !== index} aria-hidden={active !== index} className={styles.reel} aria-label={project.name}>
              {Math.abs(index - active) <= 1 && <Reel project={{ ...project, ...votes[project.slug] }}
                onVote={(result) => setVotes((old) => ({ ...old, [project.slug]: result }))} active={active === index}
                playing={autoplay ?? !reduced} setPlaying={setAutoplay} hint={hint && !index} />}
            </article>
          ))}
        </div>}
    </div>
  );
}

function Reel({ project, active, playing, setPlaying, hint, onVote }: {
  onVote: (result: Pick<Project, "votes" | "voted">) => void;
  project: Project; active: boolean; playing: boolean; setPlaying: (value: boolean) => void; hint: boolean;
}) {
  const t = useTranslator();
  const locale = useLocale();
  const { formatNumber } = useFormats();
  const [failed, setFailed] = useState<string[]>([]);
  const tier = getProjectLevel(project.votes);
  const screens = projectScreens(project).filter(({ url }) => !failed.includes(url));
  const count = screens.length;
  const [portrait, setPortrait] = useState(false);
  const [selected, select] = useState(0);
  const current = selected % (count || 1);
  const [viewing, view] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [touching, setTouching] = useState(false);
  const start = useRef<number | null>(null);
  const dragged = useRef(false);
  const rtl = locale === "fa";
  const running = active && playing && !touching && !viewing && !hidden && count > 1;
  const date = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-US", {
    timeZone: "Asia/Tehran", month: "short", day: "numeric",
  }).format(new Date(project.createdAt));
  const items = screens.map(({ url }, i) => ({
    url, alt: t("Image {index} of {name}", { index: formatNumber(i + 1), name: project.name }),
  }));

  useEffect(() => {
    const visibility = () => setHidden(document.hidden);
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => select((current + 1) % count), 6000);
    return () => window.clearTimeout(timer);
  }, [count, current, running]);

  function choose(index: number) {
    setPlaying(false);
    select((index + count) % count);
  }

  return (
    <>
      <div className={styles.media} onKeyDown={(event) => {
        if (count < 2 || viewing || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        choose(current + ((event.key === "ArrowLeft") === rtl ? 1 : -1));
      }}>
        {count > 0 ? <>
          <Image unoptimized loading={active ? "eager" : "lazy"} fill src={items[current].url} className={styles.blur} alt=""
            onLoad={({ currentTarget: img }) => setPortrait(img.naturalHeight > 1.6 * img.naturalWidth)} />
          <div className={styles.gallery} data-portrait={portrait} role="group" aria-label={t("Project images")}
            onPointerDown={(event) => {
              setTouching(true);
              start.current = event.clientX;
              dragged.current = false;
              (event.target as HTMLElement).setPointerCapture(event.pointerId);
            }}
            onPointerCancel={() => { start.current = null; setTouching(false); }}
            onPointerUp={(event) => {
              setTouching(false);
              if (start.current === null) return;
              const delta = event.clientX - start.current;
              start.current = null;
              if (Math.abs(delta) > 32 && count > 1) {
                dragged.current = true;
                choose(current + ((delta > 0) === rtl ? 1 : -1));
              }
            }}
            onClickCapture={(event) => {
              if (dragged.current && event.detail) event.stopPropagation();
            }}>
            {items.map(({ url, alt }, i) => {
              const offset = (i - current + count) % count;
              if (offset > 1 && offset !== count - 1) return null;
              const side = offset === 1 ? "next" : offset ? "previous" : undefined;
              return <button key={url} className={styles.frame} data-side={side} tabIndex={side ? -1 : 0}
                aria-label={side ? alt : t("View {label} full size", { label: alt })}
                onClick={() => side ? choose(i) : view(true)}>
                <Image unoptimized loading={active && !side ? "eager" : "lazy"} width={720} height={1200} draggable={false} src={url} alt=""
                  onError={() => setFailed((old) => [...old, url])} />
              </button>;
            })}
            {hint && <Hand className={styles.hint} aria-hidden />}
          </div>
          {count > 1 && <div className={styles.controls}>
            <button aria-label={t("Previous image")} onClick={() => choose(current - 1)}><ChevronLeft /></button>
            {items.map(({ url }, i) => <button key={url} className={styles.track} aria-current={i === current}
              data-playing={running && i === current} aria-label={t("Image {index}", { index: formatNumber(i + 1) })}
              onClick={() => choose(i)} />)}
            <button aria-label={t("Next image")} onClick={() => choose(current + 1)}><ChevronRight /></button>
            <button aria-label={t(playing ? "Pause images" : "Play images")} onClick={() => setPlaying(!playing)}>
              {playing ? <Pause /> : <Play />}
            </button>
          </div>}
        </> : <div className={styles.blank}><ProjectIcon project={project} size="lg" /><bdi>{project.name}</bdi></div>}
      </div>
      <div className={styles.info}>
        <div className={styles.identity}>
          <ProjectIcon project={project} />
          <div><h2 dir="auto">{project.name}</h2>
            <div className={styles.maker}><MakerAvatar maker={project.maker} className={styles.avatar} /><bdi>{project.maker.name}</bdi></div>
          </div>
          {count > 0 && <button aria-label={t("View {label} full size", { label: project.name })} onClick={() => view(true)}><Maximize size={20} /></button>}
        </div>
        <p dir="auto">{project.tagline}</p>
        {project.description !== project.tagline && <p className={styles.description} dir="auto">{project.description}</p>}
        {!!project.tags.length && <div className={styles.tags}>{project.tags.slice(0, 3).map((tag) => <bdi key={tag}>{tag}</bdi>)}</div>}
        <div className={styles.level}>
          <strong><Trophy size={16} />{t("Level")} {formatNumber(tier.level)} · {t(tier.name)}</strong>
          <span>{tier.next ? t("{count} votes to level {level}", { count: formatNumber(tier.next.minimum - project.votes), level: formatNumber(tier.next.level) }) : t("Highest project level")}</span>
          <progress aria-label={t("Project level progress")} max={1} value={tier.progress} />
        </div>
        <div className={styles.stats}>
          <Vote project={project} className={styles.vote} onVote={onVote} />
          <span><Activity size={17} />{t(stageLabels[project.stage])}</span>
          <time dateTime={project.createdAt}><CalendarDays size={17} />{date}</time>
        </div>
        <div className={styles.actions}>
          {project.website && <a href={project.website} target="_blank" rel="noopener noreferrer">{t("Visit website")}<ArrowUpRight size={20} /></a>}
          <Link prefetch={false} href={`/projects/${encodeURIComponent(project.slug)}`}>{t("Details")}</Link>
        </div>
      </div>
      {viewing && count > 0 && <MediaViewer items={items} start={current} onClose={() => view(false)} />}
    </>
  );
}
