import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Toolbar } from "radix-ui";
import {
  Bold, Code, CornerDownLeft, Heading2, Heading3, Italic, Link2, List, ListOrdered,
  Pilcrow, Quote, Redo2, SquareCode, Undo2, type LucideIcon,
} from "lucide-react";
import { commandsCtx, editorViewCtx, type Editor } from "@milkdown/kit/core";
import type { Ctx } from "@milkdown/kit/ctx";
import {
  findLink, getCommonmarkFormat, insertHardbreakCommand, removeLinkCommand, setLinkCommand,
  toggleBlockquoteCommand, toggleBulletListCommand, toggleOrderedListCommand,
} from "@milkdown/kit/preset/commonmark";
import { newlineInCode, setBlockType, toggleMark } from "@milkdown/kit/prose/commands";
import { redo, undo } from "@milkdown/kit/prose/history";
import { keydownHandler } from "@milkdown/kit/prose/keymap";
import { TextSelection, type Command, type EditorState } from "@milkdown/kit/prose/state";
import { safeUrl } from "../../lib/blog-markdown";
import { direction } from "../../lib/locale";
import { useLocale, useTranslator } from "../ui/locale-provider";
import styles from "./blogs.module.css";

function lineBreak(ctx: Ctx): Command {
  return (state, dispatch) => {
    if (newlineInCode(state, dispatch)) return true;
    if (!(state.selection instanceof TextSelection)) return false;
    const { $cursor } = state.selection;
    const breakType = state.schema.nodes.hardbreak;
    // Milkdown turns two trailing breaks into a paragraph. Only let it replace
    // the previous character when the caret actually follows that last break.
    if ($cursor && !$cursor.nodeAfter && $cursor.nodeBefore?.type === breakType) {
      return ctx.get(commandsCtx).get(insertHardbreakCommand.key)()(state, dispatch);
    }
    dispatch?.(state.tr.setMeta("hardbreak", true).replaceSelectionWith(breakType.create(), false).scrollIntoView());
    return true;
  };
}

export function formattingShortcuts(ctx: Ctx) {
  return keydownHandler({
    "Shift-Enter": lineBreak(ctx),
    "Mod-Alt-8": () => ctx.get(commandsCtx).call(toggleBulletListCommand.key),
    "Mod-Alt-7": () => ctx.get(commandsCtx).call(toggleOrderedListCommand.key),
    "Mod-Shift-b": () => ctx.get(commandsCtx).call(toggleBlockquoteCommand.key),
  });
}

export function canLink(state: EditorState) {
  // Select All spans the document boundaries even for one paragraph.
  const { $from, $to } = TextSelection.between(state.selection.$from, state.selection.$to);
  return $from.sameParent($to) && $from.parent.type.allowsMarkType(state.schema.marks.link);
}

function LinkDialog({ editor, close }: { editor: Editor; close: () => void }) {
  const t = useTranslator();
  const dialog = useRef<HTMLDialogElement>(null);
  const [invalid, setInvalid] = useState(false);
  const view = editor.ctx.get(editorViewCtx);
  const existing = findLink(view.state, view.state.schema.marks.link);

  useEffect(() => { dialog.current?.showModal(); }, []);

  function apply(href?: string) {
    const commands = editor.ctx.get(commandsCtx);
    if (href) commands.call(setLinkCommand.key, { href });
    else commands.call(removeLinkCommand.key);
    dialog.current?.close();
  }

  return createPortal(<dialog className={styles.linkDialog} ref={dialog} aria-label={t("Link")}
    onClose={() => { close(); view.focus(); }}>
    <form className={styles.card} onChange={event => event.stopPropagation()} onSubmit={event => {
      event.stopPropagation();
      event.preventDefault();
      const href = safeUrl(String(new FormData(event.currentTarget).get("url")).trim());
      if (href) apply(href);
      else setInvalid(true);
    }}>
      <h3>{t("Link")}</h3>
      <label>{t("URL")}<input dir="ltr" name="url" inputMode="url" defaultValue={existing?.href}
        placeholder="https://" aria-invalid={invalid} onInput={() => setInvalid(false)} /></label>
      {invalid && <p role="alert">{t("Enter an HTTP or HTTPS link without credentials.")}</p>}
      <div className={styles.meta}>
        <button className="button primary">{t("Apply link")}</button>
        {existing && <button className="button" type="button" onClick={() => apply()}>{t("Remove link")}</button>}
        <button className="button" type="button" onClick={() => dialog.current?.close()}>{t("Cancel")}</button>
      </div>
    </form>
  </dialog>, document.body);
}

type Props = { editor: Editor; linkOpen: boolean; setLinkOpen: (open: boolean) => void };

export function BlogToolbar({ editor, linkOpen, setLinkOpen }: Props) {
  const t = useTranslator();
  const locale = useLocale();
  const view = editor.ctx.get(editorViewCtx);
  const { state } = view;
  const commands = editor.ctx.get(commandsCtx);
  const { nodes, marks } = state.schema;
  const format = getCommonmarkFormat(editor.ctx, state);
  const mod = /Mac|iPad|iPhone/.test(navigator.platform) ? "Meta" : "Control";

  function tool(label: string, Icon: LucideIcon, shortcut: string, command: Command, pressed?: boolean) {
    const keys = shortcut.replace("Mod", mod);
    return <Toolbar.Button type="button" aria-label={t(label)} aria-pressed={pressed} aria-keyshortcuts={keys}
      title={t(label) + " (" + keys.replace("Control", "Ctrl").replace("Meta", "⌘") + ")"}
      disabled={!command(state)} onMouseDown={event => event.preventDefault()}
      onClick={() => { view.focus(); command(view.state, view.dispatch, view); }}>
      <Icon size={18} aria-hidden />
    </Toolbar.Button>;
  }

  return <>
    <Toolbar.Root className={styles.toolbar} dir={direction(locale)} aria-label={t("Formatting")}>
      {tool("Paragraph", Pilcrow, "Mod+Alt+0", setBlockType(nodes.paragraph), format.block === "paragraph")}
      {tool("Heading 2", Heading2, "Mod+Alt+2", setBlockType(nodes.heading, { level: 2 }), format.headingLevel === 2)}
      {tool("Heading 3", Heading3, "Mod+Alt+3", setBlockType(nodes.heading, { level: 3 }), format.headingLevel === 3)}
      {tool("Bold", Bold, "Mod+B", toggleMark(marks.strong), format.strong)}
      {tool("Italic", Italic, "Mod+I", toggleMark(marks.emphasis), format.emphasis)}
      {tool("Inline code", Code, "Mod+E", toggleMark(marks.inlineCode), format.inlineCode)}
      {tool("Link", Link2, "Mod+K", (state, dispatch) => {
        if (!canLink(state)) return false;
        if (dispatch) setLinkOpen(true);
        return true;
      }, !!format.link)}
      {tool("Bulleted list", List, "Mod+Alt+8", commands.get(toggleBulletListCommand.key)(), format.list === "bullet")}
      {tool("Numbered list", ListOrdered, "Mod+Alt+7", commands.get(toggleOrderedListCommand.key)(), format.list === "ordered")}
      {tool("Quote", Quote, "Mod+Shift+B", commands.get(toggleBlockquoteCommand.key)(), format.blockquote)}
      {tool("Code block", SquareCode, "Mod+Alt+C", setBlockType(nodes.code_block), format.block === "code_block")}
      {tool("Line break", CornerDownLeft, "Shift+Enter", lineBreak(editor.ctx))}
      {tool("Undo", Undo2, "Mod+Z", undo)}
      {tool("Redo", Redo2, "Mod+Shift+Z", redo)}
    </Toolbar.Root>
    {linkOpen && <LinkDialog editor={editor} close={() => setLinkOpen(false)} />}
  </>;
}
