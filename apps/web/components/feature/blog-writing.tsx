"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { useRouter } from "../../lib/locale-navigation";
import { textDirection } from "../../lib/text-direction";
import { useTranslator } from "../ui/locale-provider";
import Link from "../ui/locale-link";
import { isApiStatus, Page, Status } from "./shared";
import { editPath, missingProject, PrivateResource, SignIn, StartRevision, SubmissionInfo, type Submission } from "./blog-dashboard";
import styles from "./blogs.module.css";

type Draft = Submission & { body: string };

export function BlogWriting({ id }: { id?: string }) {
  const t = useTranslator();
  return <Page title={t(id ? "Blog post" : "Write a blog")} action={<Link className="button" href="/dashboard/blogs">{t("My blogs")}</Link>}>
    {id ? <PrivateResource<Draft> path={`/me/blogs/${encodeURIComponent(id)}`}>{item =>
      item.status === "draft" ? <DraftForm documentKey={item.id} initial={item} /> : <article className={styles.card}>
        <h2 dir={textDirection(item.title) ?? "auto"}>{item.title}</h2>
        <SubmissionInfo item={item} />
        <p dir={textDirection(item.summary) ?? "auto"}>{item.summary}</p>
        <div className={styles.source} dir="auto">{item.body}</div>
        {item.status === "rejected" && <StartRevision source={{ rejectedSubmissionId: item.id }} />}
      </article>
    }</PrivateResource> : <PrivateResource<{ handle: string }> path="/auth/me">{maker => <DraftForm documentKey={"new:" + maker.handle} />}</PrivateResource>}
  </Page>;
}

function DraftForm({ documentKey, initial }: { documentKey: string; initial?: Draft }) {
  const t = useTranslator();
  const router = useRouter();
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [saved, setSaved] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const dirty = useRef(false);
  const [storageError, setStorageError] = useState(false);

  // Carry incomplete input across the full-page locale change, only in this tab.
  useEffect(() => {
    const key = "vhouse:blog-language";
    try {
      const stored = sessionStorage.getItem(key);
      if (!stored) return;
      sessionStorage.removeItem(key);
      const copy = JSON.parse(stored);
      if (copy.key !== documentKey || copy.revision !== initial?.revision) return;
      for (const name of ["title", "summary", "body"]) {
        const field = form.current?.elements.namedItem(name);
        if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.value = copy.fields[name];
      }
      dirty.current = true;
    } catch {
      // Storage can be disabled. Keep normal editing available.
    }
  }, [documentKey, initial]);

  useEffect(() => {
    function changeLanguage(event: Event) {
      if (busy) return event.preventDefault();
      if (!dirty.current || !form.current) return;
      try {
        const fields = Object.fromEntries(new FormData(form.current));
        sessionStorage.setItem("vhouse:blog-language", JSON.stringify({ key: documentKey, revision: draft?.revision, fields }));
        dirty.current = false;
      } catch {
        event.preventDefault();
        setStorageError(true);
      }
    }
    function warn(event: BeforeUnloadEvent) {
      if (dirty.current) event.preventDefault();
    }
    function confirmExit(event: MouseEvent) {
      if (!dirty.current || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
      const link = event.target instanceof Element && event.target.closest("a[href]");
      if (!link || link.getAttribute("target") === "_blank" || link.getAttribute("href")?.startsWith("#")) return;
      if (busy || !window.confirm(t("Discard unsaved changes?"))) event.preventDefault();
      else dirty.current = false;
    }
    document.addEventListener("click", confirmExit, true);
    window.addEventListener("vhouse:before-language-change", changeLanguage);
    window.addEventListener("beforeunload", warn);
    return () => {
      document.removeEventListener("click", confirmExit, true);
      window.removeEventListener("vhouse:before-language-change", changeLanguage);
      window.removeEventListener("beforeunload", warn);
    };
  }, [busy, documentKey, draft, t]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter));
    setBusy(true);
    setError(undefined);
    try {
      const result = await api<Draft>(draft ? "/me/blogs/" + encodeURIComponent(draft.id) : "/me/blogs", {
        method: draft ? "PATCH" : "POST",
        body: JSON.stringify({ ...fields, revision: draft?.revision }),
      });
      setDraft(result);
      dirty.current = false;
      setSaved(true);
      setStorageError(false);
      if (!draft) router.replace(editPath(result.id));
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  return <form ref={form} className={styles.card} onSubmit={save} onChange={() => { dirty.current = true; setSaved(false); }}>
    {draft && <SubmissionInfo item={draft} />}
    <label>{t("Title")}<input name="title" dir="auto" defaultValue={initial?.title} maxLength={160} disabled={busy} /></label>
    <label>{t("Summary")}<textarea name="summary" dir="auto" defaultValue={initial?.summary} maxLength={600} disabled={busy} /></label>
    <label>{t("Body")}<textarea name="body" dir="auto" rows={12} defaultValue={initial?.body} maxLength={12000} disabled={busy} /></label>
    <div><button className="button primary" disabled={busy}>{t("Save draft")}</button></div>
    {saved && <Status>{t("Draft saved.")}</Status>}
    {storageError && <Status error>{t("Save your draft before changing language.")}</Status>}
    {isApiStatus(error, 401) ? <SignIn newTab /> : missingProject(error) ? <>
      <Status error>{t("Linked project not found.")}</Status>
      <button className="button" name="projectSlug" value="">{t("Continue without the project")}</button>
    </> : error != null && <Status error>{t(isApiStatus(error, 409) ? "This draft changed. Reopen it from My blogs." :
      isApiStatus(error, 400) ? "Use at least 2 characters for the title and body and 8 for the summary, or leave them blank. Check Markdown and links." :
      "Changes could not be saved. Try again.")}</Status>}
  </form>;
}
