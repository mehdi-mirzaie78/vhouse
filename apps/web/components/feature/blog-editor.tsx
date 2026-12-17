import { useEffect } from "react";
import { Milkdown, MilkdownProvider, useEditor } from "@milkdown/react";
import { Editor, defaultValueCtx, editorViewOptionsCtx, preserveSourceCtx, rootCtx } from "@milkdown/kit/core";
import {
  commonmark, headingSchema, insertHrInputRule, remarkPreserveEmptyLinePlugin, wrapInHeadingInputRule,
} from "@milkdown/kit/preset/commonmark";
import { history } from "@milkdown/kit/plugin/history";
import { Plugin } from "@milkdown/kit/prose/state";
import { textblockTypeInputRule } from "@milkdown/kit/prose/inputrules";
import { $inputRule, $prose, getMarkdown } from "@milkdown/kit/utils";
import { fromMarkdown } from "mdast-util-from-markdown";
import { prepareBlog, safeUrl } from "../../lib/blog-markdown";
import { useTranslator } from "../ui/locale-provider";
import "@milkdown/kit/prose/view/style/prosemirror.css";

const preset = commonmark.filter(plugin =>
  plugin !== insertHrInputRule && plugin !== wrapInHeadingInputRule && !remarkPreserveEmptyLinePlugin.includes(plugin)
);

// Unsupported heading markers must stay literal, including the triggering space.
const blogHeading = $inputRule(ctx => textblockTypeInputRule(
  /^(#{2,3})\s$/, headingSchema.type(ctx), match => ({ level: match[1].length }),
));

type Props = {
  source: string;
  onChange: (value: string) => void;
  onReady: () => void;
  onFailure: () => void;
};

function EditorView({ source, onChange, onReady, onFailure }: Props) {
  const t = useTranslator();
  const { loading, get } = useEditor(root => Editor.make()
    .config(ctx => {
      ctx.set(rootCtx, root);
      ctx.set(defaultValueCtx, source);
      ctx.set(preserveSourceCtx, true);
      ctx.set(editorViewOptionsCtx, {
        attributes: { role: "textbox", "aria-label": t("Body"), "aria-multiline": "true" },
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
    .use($prose(ctx => new Plugin({
      filterTransaction(tr) {
        if (!tr.docChanged) return true;
        let allowed = true;
        tr.doc.descendants(node => {
          const type = node.type.name;
          if (["image", "html", "hr"].includes(type) ||
              (type === "heading" && ![2, 3].includes(node.attrs.level)) ||
              node.marks.some(mark => mark.type.name === "link" && !safeUrl(mark.attrs.href))) allowed = false;
          return allowed;
        });
        return allowed;
      },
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
    }))));

  useEffect(() => {
    if (!loading) {
      if (get()) onReady();
      else onFailure();
    }
  }, [loading]);
  return <Milkdown />;
}

export function supported(source: string) {
  return !source.trim() || prepareBlog(fromMarkdown(source));
}

export function BlogEditor(props: Props) {
  return <MilkdownProvider><EditorView {...props} /></MilkdownProvider>;
}
