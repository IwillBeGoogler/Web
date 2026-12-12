import { Extension } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { isMermaid } from "@/contexts/reading/domain/codeBlocks";
import { drawMermaid } from "@/contexts/reading/ui/MermaidBlock";

const DRAW_MS = 400;
let seq = 0;

/** The ```mermaid blocks of a document that the reader draws: single blocks, not tabs of a group. */
function mermaidBlocks(doc: PmNode): { end: number; code: string }[] {
  const out: { end: number; code: string }[] = [];
  doc.descendants((n, pos) => {
    if (n.type.name !== "codeBlock") return true;
    if (!n.attrs.group && isMermaid(n.attrs.language as string | null, n.textContent)) out.push({ end: pos + n.nodeSize, code: n.textContent });
    return false;
  });
  return out;
}

/**
 * Under every ```mermaid block the editor shows the diagram the reader will see. The block itself stays an ordinary code block; the
 * preview is a widget that is redrawn after the author pauses, and shows mermaid's message when the source does not parse.
 */
export const MermaidPreview = Extension.create({
  name: "mermaidPreview",
  addProseMirrorPlugins() {
    const els = new Map<number, HTMLElement>();
    const timers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
    const schedule = (el: HTMLElement, code: string) => {
      if (el.dataset.code === code) return;
      el.dataset.code = code;
      clearTimeout(timers.get(el));
      timers.set(
        el,
        setTimeout(() => {
          if (!el.isConnected || el.dataset.code !== code) return;
          if (!code.trim()) return void el.replaceChildren();
          drawMermaid(`mmd-ed-${++seq}`, code).then(
            (svg) => {
              if (el.dataset.code !== code) return;
              delete el.dataset.error;
              el.innerHTML = svg;
            },
            (e: unknown) => {
              if (el.dataset.code !== code) return;
              el.dataset.error = "";
              el.textContent = e instanceof Error ? e.message : String(e);
            },
          );
        }, DRAW_MS),
      );
    };
    return [
      new Plugin({
        props: {
          decorations: (state) => {
            const blocks = mermaidBlocks(state.doc);
            if (!blocks.length) return DecorationSet.empty;
            return DecorationSet.create(
              state.doc,
              blocks.map((b, i) =>
                Decoration.widget(
                  b.end,
                  () => {
                    const el = document.createElement("div");
                    el.className = "rich-mermaid";
                    el.contentEditable = "false";
                    els.set(i, el);
                    schedule(el, b.code);
                    return el;
                  },
                  { key: `mermaid-${i}`, side: -1, ignoreSelection: true, stopEvent: () => true },
                ),
              ),
            );
          },
        },
        view: () => ({
          // a widget with the same key keeps its DOM, so a changed source is redrawn from here
          update: (view) => {
            mermaidBlocks(view.state.doc).forEach((b, i) => {
              const el = els.get(i);
              if (el?.isConnected) schedule(el, b.code);
            });
          },
        }),
      }),
    ];
  },
});
