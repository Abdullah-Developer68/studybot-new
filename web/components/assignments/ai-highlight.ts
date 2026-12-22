import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { SentenceScore } from "@/types/assignment";

export const aiHighlightPluginKey = new PluginKey<SentenceScore[]>(
  "aiHighlight",
);

function buildDecorations(
  doc: Parameters<typeof DecorationSet.create>[0],
  flagged: SentenceScore[],
) {
  if (!flagged || flagged.length === 0) return DecorationSet.empty;

  const decorations: Decoration[] = [];

  doc.descendants((node, pos) => {
    if (!node.isTextblock) return;

    // Build exact character-offset map for text nodes inside this block
    let blockText = "";
    const spans: Array<{ start: number; end: number; pmPos: number }> = [];
    node.forEach((child, offset) => {
      if (child.isText && child.text) {
        const start = blockText.length;
        blockText += child.text;
        spans.push({
          start,
          end: blockText.length,
          pmPos: pos + 1 + offset,
        });
      }
    });

    if (!blockText) return;

    const toPmPos = (charIdx: number) => {
      for (const s of spans) {
        if (charIdx >= s.start && charIdx <= s.end) {
          return s.pmPos + (charIdx - s.start);
        }
      }
      return null;
    };

    for (const item of flagged) {
      if (typeof item?.sentence !== "string") continue;
      const snippet = item.sentence.trim();
      if (snippet.length < 4) continue;

      let searchFrom = 0;
      while (searchFrom < blockText.length) {
        const idx = blockText.indexOf(snippet, searchFrom);
        if (idx < 0) break;

        const from = toPmPos(idx);
        const to = toPmPos(idx + snippet.length);
        if (from !== null && to !== null && to > from) {
          const cls =
            item.score >= 70 ? "ai-highlight-high" : "ai-highlight-mixed";
          decorations.push(
            Decoration.inline(from, to, {
              class: cls,
              title: `${Math.round(item.score)}% AI`,
            }),
          );
        }
        searchFrom = idx + snippet.length;
      }
    }
  });

  return DecorationSet.create(doc, decorations);
}

// Non-destructive ProseMirror plugin that highlights flagged sentences live
export const AiHighlightExtension = Extension.create<{
  flagged: SentenceScore[];
}>({
  name: "aiHighlight",

  addOptions() {
    return { flagged: [] };
  },

  addProseMirrorPlugins() {
    const initialFlagged = this.options.flagged;

    return [
      new Plugin({
        key: aiHighlightPluginKey,
        state: {
          init: () => initialFlagged,
          apply(tr, prev) {
            const next = tr.getMeta(aiHighlightPluginKey);
            return Array.isArray(next) ? next : prev;
          },
        },
        props: {
          decorations(state) {
            const flagged = aiHighlightPluginKey.getState(state) ?? [];
            return buildDecorations(state.doc, flagged);
          },
        },
      }),
    ];
  },
});
