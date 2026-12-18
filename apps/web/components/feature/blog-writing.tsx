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
import type { BlogEditor, BlogSession } from "./blog-editor";

type Draft = Submission & { body: string };

function updateDirection(field: HTMLInputElement | HTMLTextAreaElement) {
  field.dir = textDirection(field.value) ?? "auto";
}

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
  const [imagesPending, setImagesPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [saved, setSaved] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const dirty = useRef(false);
  const [storageError, setStorageError] = useState(false);
  const body = useRef<HTMLInputElement>(null);
  const activeField = useRef<HTMLInputElement | HTMLTextAreaElement | "body" | null>(null);
  const session = useRef<BlogSession | undefined>(undefined);
  const snapshot = useRef<(dirty: boolean, focused: boolean) => BlogSession>(null);
  const [VisualEditor, setVisualEditor] = useState<typeof BlogEditor>();
  const [editorState, setEditorState] = useState<"loading" | "ready" | "legacy" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);

  // Carry incomplete input across the full-page locale change, only in this tab.
  useEffect(() => {
    // Initialize once. React reapplies a hidden input's defaultValue on rerender.
    if (body.current && !dirty.current) body.current.value = initial?.body ?? "";
    const key = "vhouse:blog-language";
    try {
      const stored = sessionStorage.getItem(key);
      if (!stored) return;
      sessionStorage.removeItem(key);
      const copy = JSON.parse(stored);
      if (copy.key !== documentKey || copy.revision !== initial?.revision) return;
      session.current = copy.editor;
      for (const name of ["title", "summary", "body"]) {
        const field = form.current?.elements.namedItem(name);
        if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
          if (copy.fields) field.value = copy.fields[name];
          if (name === "body") continue;
          updateDirection(field);
          if (copy.range?.name === name) {
            field.focus();
            field.setSelectionRange(copy.range.start, copy.range.end, copy.range.direction);
          }
        }
      }
      dirty.current = !!copy.fields;
    } catch {
      // Storage can be disabled. Keep normal editing available.
    }
  }, [documentKey, initial]);

  useEffect(() => {
    let active = true;
    import("./blog-editor").then(module => {
      if (!active) return;
      if (!module.supported(body.current!.value)) setEditorState("legacy");
      else setVisualEditor(() => module.BlogEditor);
    }).catch(() => { if (active) setEditorState("failed"); });
    return () => { active = false; };
  }, [attempt]);

  function retryEditor() {
    setVisualEditor(undefined);
    setEditorState("loading");
    setAttempt(n => n + 1);
  }

  function changeBody(value: string) {
    if (!body.current) return;
    body.current.value = value;
    dirty.current = true;
    setSaved(false);
  }

  useEffect(() => {
    function changeLanguage(event: Event) {
      if (busy || imagesPending) return event.preventDefault();
      const active = activeField.current;
      if (!form.current || (!dirty.current && !active)) return;
      try {
        const fields = dirty.current ? Object.fromEntries(new FormData(form.current)) : undefined;
        const range = active && active !== "body" ? {
          name: active.name, start: active.selectionStart, end: active.selectionEnd, direction: active.selectionDirection,
        } : undefined;
        sessionStorage.setItem("vhouse:blog-language", JSON.stringify({
          key: documentKey, revision: draft?.revision, fields, range, editor: snapshot.current?.(dirty.current, active === "body"),
        }));
        dirty.current = false;
      } catch {
        if (dirty.current) {
          event.preventDefault();
          setStorageError(true);
        }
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
  }, [busy, imagesPending, documentKey, draft, t]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || imagesPending || editorState !== "ready") return;
    const fields = Object.fromEntries(new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter));
    if (draft && fields.body === draft.body) delete fields.body;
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
    <label>{t("Title")}<input name="title" dir={textDirection(initial?.title) ?? "auto"} onInput={e => updateDirection(e.currentTarget)}
      onFocus={e => { activeField.current = e.currentTarget; }}
      defaultValue={initial?.title} maxLength={160} disabled={busy} /></label>
    <label>{t("Summary")}<textarea name="summary" dir={textDirection(initial?.summary) ?? "auto"} onInput={e => updateDirection(e.currentTarget)}
      onFocus={e => { activeField.current = e.currentTarget; }}
      defaultValue={initial?.summary} maxLength={600} disabled={busy} /></label>
    {/* A textarea would normalize CRLF even when only the title changes. */}
    <input type="hidden" ref={body} name="body" />
    <div>{t("Body")}</div>
    {editorState === "loading" && <Status>{t("Loading…")}</Status>}
    {editorState === "failed" || editorState === "legacy" ? <div>
      <Status error>{t(editorState === "legacy" ? "Unsupported formatting. Replacing it starts with a blank body." : "Could not open the editor.")}</Status>
      <div className={styles.source} dir="auto">{body.current?.value}</div>
      <button type="button" className="button" onClick={() => {
        if (editorState === "legacy") changeBody("");
        retryEditor();
      }}>{t(editorState === "legacy" ? "Replace unsupported text" : "Try again")}</button>
    </div> : VisualEditor && <div className={styles.editor} inert={busy} onFocus={() => { activeField.current = "body"; }}>
      <VisualEditor source={body.current?.value ?? ""} session={session.current} onChange={changeBody}
        onImagesPending={setImagesPending}
        onReady={read => { snapshot.current = read; session.current = undefined; setEditorState("ready"); }}
        onFailure={() => { snapshot.current = null; setEditorState("failed"); }} />
    </div>}
    <div><button className="button primary" disabled={busy || imagesPending || editorState !== "ready"}>{t("Save draft")}</button></div>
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
