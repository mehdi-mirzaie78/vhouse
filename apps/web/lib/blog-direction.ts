import type { Node } from "@milkdown/kit/prose/model";
import type { Plugin } from "@milkdown/kit/prose/state";
import type { Decoration, DecorationSet } from "@milkdown/kit/prose/view";
import { textDirection } from "./text-direction";

type ProseMirror = {
  Plugin: typeof Plugin;
  Decoration: typeof Decoration;
  DecorationSet: typeof DecorationSet;
};

function decorate(doc: Node, { Decoration, DecorationSet }: ProseMirror) {
  const decorations: Decoration[] = [];

  // Collect only visible prose, so nested blocks contribute to their list or quote.
  function visit(node: Node, pos: number): string {
    if (node.isText) return node.marks.some(mark => mark.type.name === "inlineCode") ? "" : node.text!;
    let prose = "";
    node.forEach((child, offset) => { prose += visit(child, pos + 1 + offset); });
    const type = node.type.name;
    if (type === "code_block") prose = "";
    if (node.isBlock && node !== doc) {
      const dir = type === "code_block" ? "ltr" : textDirection(prose) ?? "auto";
      decorations.push(Decoration.node(pos, pos + node.nodeSize, { dir }, { dir }));
    }
    return prose;
  }

  visit(doc, -1);
  return DecorationSet.create(doc, decorations);
}

export function blogDirection(prose: ProseMirror) {
  return new prose.Plugin<DecorationSet>({
    state: {
      init: (_, state) => decorate(state.doc, prose),
      apply: (tr, previous) => tr.docChanged ? decorate(tr.doc, prose) : previous,
    },
    props: {
      decorations(state) { return this.getState(state); },
    },
  });
}
