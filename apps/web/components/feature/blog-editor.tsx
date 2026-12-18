import { useEffect, useRef, useState } from "react";
import { Milkdown, MilkdownProvider, useEditor } from "@milkdown/react";
import { Crepe } from "@milkdown/crepe";
import {
  editorStateOptionsCtx, editorViewCtx, editorViewOptionsCtx, parserCtx, serializerCtx,
} from "@milkdown/kit/core";
import { hardbreakSchema, inlineCodeAttr, remarkPreserveEmptyLinePlugin } from "@milkdown/kit/preset/commonmark";
import { Plugin, Selection } from "@milkdown/kit/prose/state";
import type { Node } from "@milkdown/kit/prose/model";
import { Decoration, DecorationSet } from "@milkdown/kit/prose/view";
import { $prose, getMarkdown } from "@milkdown/kit/utils";
import { parseBlogMarkdown, prepareBlog, safeUrl } from "../../lib/blog-markdown";
import {
  importableMarkdown, looksLikeMarkdown, maxMarkdownFileBytes,
  maxMarkdownLength, readUtf8Markdown,
} from "../../lib/blog-import";
import { blogDirection } from "../../lib/blog-direction";
import { useTranslator } from "../ui/locale-provider";
import styles from "./blogs.module.css";
import "@milkdown/kit/prose/view/style/prosemirror.css";
import "@milkdown/crepe/theme/classic.css";

function allowedDocument(doc: Node) {
  let allowed = true;
  doc.descendants(node => {
    const type = node.type.name;
    if (["image", "image-block"].includes(type)) allowed = false;
    if (type === "html" ||
        (type === "heading" && (node.attrs.level < 1 || node.attrs.level > 6)) ||
        node.marks.some(mark => mark.type.name === "link" && !safeUrl(mark.attrs.href))) allowed = false;
    return allowed;
  });
  return allowed;
}

function insertMarkdown(
  view: import("@milkdown/kit/prose/view").EditorView,
  ctx: import("@milkdown/kit/ctx").Ctx,
  source: string,
  startingDoc: Node,
  startingSelection: Selection,
) {
  if (!importableMarkdown(source) || !view.state.doc.eq(startingDoc) || !view.state.selection.eq(startingSelection)) return false;
  try {
    const parsed = ctx.get(parserCtx)(source);
    const transaction = view.state.tr.replaceSelection(parsed.slice(0));
    if (!allowedDocument(transaction.doc) || !importableMarkdown(ctx.get(serializerCtx)(transaction.doc))) return false;
    view.dispatch(transaction.scrollIntoView());
  } catch {
    return false;
  }
  view.focus();
  return true;
}

export type BlogSession = { doc?: unknown; selection: unknown; focused: boolean };

type Props = {
  source: string;
  onChange: (value: string) => void;
  session?: BlogSession;
  onReady: (snapshot: (dirty: boolean, focused: boolean) => BlogSession) => void;
  onFailure: () => void;
};

function EditorView({ source, session, onChange, onReady, onFailure }: Props) {
  const t = useTranslator();
  const fileInput = useRef<HTMLInputElement>(null);
  const plainPaste = useRef(false);
  const [importMessage, setImportMessage] = useState("");
  const { loading, get } = useEditor(root => {
    const crepe = new Crepe({
      root,
      defaultValue: source,
      preserveSource: true,
      features: { [Crepe.Feature.Latex]: false, [Crepe.Feature.ImageBlock]: false },
      featureConfigs: {
        [Crepe.Feature.Toolbar]: {
          boldLabel: t("Bold"),
          codeLabel: t("Inline code"),
          italicLabel: t("Italic"),
          linkLabel: t("Link"),
          strikethroughLabel: t("Strikethrough"),
        },
        [Crepe.Feature.LinkTooltip]: {
          editButton: t("Edit link"),
          removeButton: t("Remove link"),
          confirmButton: t("Apply link"),
          inputPlaceholder: t("Paste link…"),
          onCopyLink: link => { void navigator.clipboard?.writeText(link); },
        },
        [Crepe.Feature.BlockEdit]: {
          textGroup: {
            label: t("Text"),
            text: { label: t("Paragraph") },
            h1: { label: t("Heading 1") },
            h2: { label: t("Heading 2") },
            h3: { label: t("Heading 3") },
            h4: { label: t("Heading 4") },
            h5: { label: t("Heading 5") },
            h6: { label: t("Heading 6") },
            quote: { label: t("Quote") },
            divider: { label: t("Divider") },
          },
          listGroup: {
            label: t("Lists"),
            bulletList: { label: t("Bulleted list") },
            orderedList: { label: t("Numbered list") },
            taskList: { label: t("Task list") },
          },
          advancedGroup: {
            label: t("Advanced"),
            image: null,
            codeBlock: { label: t("Code block") },
            table: { label: t("Table") },
            math: null,
          },
        },
        [Crepe.Feature.CodeMirror]: {
          searchPlaceholder: t("Search"),
          noResultText: t("No results found"),
          copyText: t("Copy code"),
          previewToggleText: preview => t(preview ? "Show code" : "Preview"),
          previewLabel: t("Preview"),
          previewLoading: t("Loading preview…"),
        },
        [Crepe.Feature.Placeholder]: { text: t("Write something…"), mode: "block" },
      },
    });

    // Empty paragraphs must not turn into raw HTML in the saved Markdown.
    void crepe.editor.remove(remarkPreserveEmptyLinePlugin);
    crepe.editor.use($prose(() => blogDirection({ Plugin, Decoration, DecorationSet })));
    crepe.editor.use($prose(ctx => new Plugin({
      filterTransaction: tr => !tr.docChanged || allowedDocument(tr.doc),
      view: () => ({
        update(view, previous) {
          if (view.state.doc.eq(previous.doc)) return;
          try {
            onChange(getMarkdown()(ctx));
          } catch {
            onFailure();
          }
        },
      }),
    })));

    crepe.editor.config(ctx => {
      ctx.set(inlineCodeAttr.key, () => ({ dir: "ltr" }));
      ctx.update(hardbreakSchema.key, previous => ctx => ({
        ...previous(ctx), linebreakReplacement: true, toDOM: () => ["br"],
      }));
      ctx.update(editorViewOptionsCtx, previous => ({
        ...previous,
        attributes: {
          ...previous.attributes,
          dir: "auto",
          role: "textbox",
          "aria-label": t("Body"),
          "aria-multiline": "true",
        },
        handleKeyDown(view, event) {
          if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "v") {
            plainPaste.current = true;
            setTimeout(() => { plainPaste.current = false; }, 0);
          }
          return previous.handleKeyDown?.(view, event) ?? false;
        },
        handleDOMEvents: {
          ...previous.handleDOMEvents,
          drop(view, event) {
            if (view.dragging) return false;
            event.preventDefault();
            return true;
          },
          paste(view, event) {
            const clipboard = event.clipboardData;
            const forcePlainText = plainPaste.current;
            plainPaste.current = false;
            if (!clipboard) return false;
            event.preventDefault();
            const plain = clipboard.getData("text/plain");
            const explicit = clipboard.getData("text/markdown");
            if (forcePlainText || view.state.selection.$from.parent.type.spec.code || (!explicit && !looksLikeMarkdown(plain))) {
              if (plain || explicit) view.pasteText(plain || explicit);
              return true;
            }
            startMarkdownImport(explicit || plain, view, view.state.doc, view.state.selection);
            return true;
          },
        },
      }));

      // Markdown cannot represent every transient state, such as a trailing empty paragraph.
      if (session) ctx.set(editorStateOptionsCtx, options => {
        if (!options.doc) return options;
        try {
          const { schema } = options.doc.type;
          const saved = session.doc ? schema.nodeFromJSON(session.doc) : options.doc;
          saved.check();
          if (saved.type !== schema.topNodeType || !allowedDocument(saved)) return options;
          const doc = saved.eq(options.doc) ? options.doc : saved;
          return { ...options, doc, selection: Selection.fromJSON(doc, session.selection) };
        } catch {
          return options;
        }
      });

    });

    return crepe;
  });

  useEffect(() => {
    if (loading) return;
    const view = get()?.ctx.get(editorViewCtx);
    if (!view) return onFailure();
    if (session?.focused) {
      view.focus();
      view.dispatch(view.state.tr.setSelection(view.state.selection).setMeta("addToHistory", false));
    }
    onReady((dirty, focused) => ({
      doc: dirty ? view.state.doc.toJSON() : undefined, selection: view.state.selection.toJSON(), focused,
    }));
  }, [loading]);

  function startMarkdownImport(
    markdown: string,
    view: import("@milkdown/kit/prose/view").EditorView,
    startingDoc: Node,
    selection: Selection,
  ) {
    const ctx = get()?.ctx;
    if (!ctx || view.isDestroyed || markdown.length > maxMarkdownLength ||
        !view.state.doc.eq(startingDoc) || !view.state.selection.eq(selection)) {
      setImportMessage(t("Import failed. The draft text is unchanged."));
      return;
    }
    if (insertMarkdown(view, ctx, markdown, startingDoc, selection)) setImportMessage(t("Markdown imported."));
    else setImportMessage(t("Import failed. The draft text is unchanged."));
  }

  async function importFile(file?: File) {
    if (!file) return;
    setImportMessage("");
    const view = get()?.ctx.get(editorViewCtx);
    if (!view || !/\.md$/i.test(file.name)) {
      setImportMessage(t("Choose a .md file."));
      return;
    }
    const startingDoc = view.state.doc;
    const selection = view.state.selection;
    let source: string | null;
    try {
      source = file.size > maxMarkdownFileBytes ? null : readUtf8Markdown(new Uint8Array(await file.arrayBuffer()));
    } catch {
      source = null;
    }
    if (!source) {
      setImportMessage(t("Import failed. The draft text is unchanged."));
      return;
    }
    startMarkdownImport(source, view, startingDoc, selection);
  }

  return <>
    <div className={styles.importer}>
      <button type="button" className="button" onClick={() => fileInput.current?.click()}>{t("Import Markdown file")}</button>
      <input ref={fileInput} type="file" accept=".md,text/markdown" aria-label={t("Import Markdown file")} hidden
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          void importFile(file);
        }} />
      {importMessage && <span role="status">{importMessage}</span>}
    </div>
    <Milkdown />
  </>;
}

export function supported(source: string) {
  if (!source.trim()) return true;
  try {
    return prepareBlog(parseBlogMarkdown(source));
  } catch {
    return false;
  }
}

export function BlogEditor(props: Props) {
  return <MilkdownProvider><EditorView {...props} /></MilkdownProvider>;
}
