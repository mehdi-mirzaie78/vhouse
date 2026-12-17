import { useEffect, useReducer, useState } from "react";
import { Milkdown, MilkdownProvider, useEditor } from "@milkdown/react";
import {
  Editor, defaultValueCtx, editorStateOptionsCtx, editorViewCtx, editorViewOptionsCtx, preserveSourceCtx, rootCtx,
} from "@milkdown/kit/core";
import {
  commonmark, hardbreakSchema, headingSchema, inlineCodeAttr, insertHrInputRule, remarkPreserveEmptyLinePlugin, wrapInHeadingInputRule,
} from "@milkdown/kit/preset/commonmark";
import { history } from "@milkdown/kit/plugin/history";
import { Plugin, Selection } from "@milkdown/kit/prose/state";
import type { Node } from "@milkdown/kit/prose/model";
import { Decoration, DecorationSet } from "@milkdown/kit/prose/view";
import { textblockTypeInputRule } from "@milkdown/kit/prose/inputrules";
import { $inputRule, $prose, getMarkdown } from "@milkdown/kit/utils";
import { fromMarkdown } from "mdast-util-from-markdown";
import { prepareBlog, safeUrl } from "../../lib/blog-markdown";
import { blogDirection } from "../../lib/blog-direction";
import { BlogToolbar, canLink, formattingShortcuts } from "./blog-toolbar";
import { useTranslator } from "../ui/locale-provider";
import "@milkdown/kit/prose/view/style/prosemirror.css";

const preset = commonmark.filter(plugin =>
  plugin !== insertHrInputRule && plugin !== wrapInHeadingInputRule && !remarkPreserveEmptyLinePlugin.includes(plugin)
);

// Unsupported heading markers must stay literal, including the triggering space.
const blogHeading = $inputRule(ctx => textblockTypeInputRule(
  /^(#{2,3})\s$/, headingSchema.type(ctx), match => ({ level: match[1].length }),
));

function allowedDocument(doc: Node) {
  let allowed = true;
  doc.descendants(node => {
    const type = node.type.name;
    if (["image", "html", "hr"].includes(type) ||
        (type === "heading" && ![2, 3].includes(node.attrs.level)) ||
        node.marks.some(mark => mark.type.name === "link" && !safeUrl(mark.attrs.href))) allowed = false;
    return allowed;
  });
  return allowed;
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
  const [linkOpen, setLinkOpen] = useState(false);
  const [, refreshToolbar] = useReducer(n => n + 1, 0);
  const { loading, get } = useEditor(root => Editor.make()
    .config(ctx => {
      ctx.set(rootCtx, root);
      ctx.set(defaultValueCtx, source);
      ctx.set(preserveSourceCtx, true);
      ctx.set(inlineCodeAttr.key, () => ({ dir: "ltr" }));
      ctx.update(hardbreakSchema.key, previous => ctx => ({ ...previous(ctx), linebreakReplacement: true }));
      // Markdown can't represent every transient state, such as a trailing empty paragraph.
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
      const shortcuts = formattingShortcuts(ctx);
      ctx.set(editorViewOptionsCtx, {
        attributes: { dir: "auto", role: "textbox", "aria-label": t("Body"), "aria-multiline": "true" },
        handleKeyDown(view, event) {
          if (event.isComposing) return false;
          if (!(event.ctrlKey || event.metaKey) || event.code !== "KeyK") return shortcuts(view, event);
          event.stopPropagation();
          if (canLink(view.state)) setLinkOpen(true);
          return true;
        },
        nodeViews: { hardbreak: () => ({ dom: document.createElement("br") }) },
        handleDOMEvents: {
          paste(view, event) {
            event.preventDefault();
            const plain = event.clipboardData?.getData("text/plain");
            if (plain) view.pasteText(plain);
            return true;
          },
          drop(_, event) {
            event.preventDefault();
            return true;
          },
        },
      });
    })
    .use(preset)
    .use(blogHeading)
    .use(history)
    .use($prose(() => blogDirection({ Plugin, Decoration, DecorationSet })))
    .use($prose(ctx => new Plugin({
      filterTransaction: tr => !tr.docChanged || allowedDocument(tr.doc),
      view: () => ({
        update(view, previous) {
          refreshToolbar();
          if (view.state.doc.eq(previous.doc)) return;
          try {
            onChange(getMarkdown()(ctx));
          } catch {
            onFailure();
          }
        },
      }),
    }))));

  useEffect(() => {
    if (loading) return;
    const view = get()?.ctx.get(editorViewCtx);
    if (!view) return onFailure();
    if (session?.focused) view.focus();
    onReady((dirty, focused) => ({
      doc: dirty ? view.state.doc.toJSON() : undefined, selection: view.state.selection.toJSON(), focused,
    }));
  }, [loading]);
  const editor = !loading && get();
  return <>
    {editor && <BlogToolbar editor={editor} linkOpen={linkOpen} setLinkOpen={setLinkOpen} />}
    <Milkdown />
  </>;
}

export function supported(source: string) {
  return !source.trim() || prepareBlog(fromMarkdown(source));
}

export function BlogEditor(props: Props) {
  return <MilkdownProvider><EditorView {...props} /></MilkdownProvider>;
}
