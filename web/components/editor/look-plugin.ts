import { Extension, type JSONContent } from "@tiptap/core";
import type { Node as DocNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { markdownToJson } from "@/lib/editor/markdown-doc";
import { textCss, unitCss } from "@/lib/editor/page-css";
import {
  type Unit,
  inlineText,
  itemNumbers,
  mapCharacters,
  matchUnits,
  unitsOf,
  walkUnits,
} from "@/lib/layout/units";
import type { DocumentLayout, RunLook, UnitLook } from "@/types/layout";

// Shows an imported file with its own fonts, colours and gaps. The document itself stays plain
// Markdown: looks are only drawn over it, by matching the text with the file it came from.

type FileLayout = Pick<DocumentLayout, "markdown" | "looks">;
type Shown = { units: Unit[]; looks: UnitLook[] } | null;
type LookState = { shown: Shown; drawn: DecorationSet };
type LookMeta = { layout?: FileLayout | null };

const lookKey = new PluginKey<LookState>("originalLook");
const REDRAW_MS = 150;

// The document as JSON, with the place of every node
function jsonWithPlaces(
  node: DocNode,
  pos: number,
  places: Map<JSONContent, number>,
) {
  const json: JSONContent = { type: node.type.name, attrs: node.attrs };
  if (node.isText) {
    json.text = node.text;
    json.marks = node.marks.map((m) => ({ type: m.type.name, attrs: m.attrs }));
  } else if (node.childCount) {
    const start = pos + 1;
    json.content = [];
    node.forEach((child, offset) => {
      json.content!.push(jsonWithPlaces(child, start + offset, places));
    });
  }
  places.set(json, pos);
  return json;
}

// Ranges of the edited text that keep the look of old words
function runsOf(before: string, after: string, runs: RunLook[]) {
  const map = before === after ? null : mapCharacters(before, after);
  const at = (i: number) => {
    const from = map ? map[i] : i;
    return from < 0 ? -1 : runs.findIndex((r) => from >= r.from && from < r.to);
  };
  const out: Array<{ from: number; to: number; run: RunLook }> = [];
  let start = 0;
  let current = -1;
  for (let i = 0; i <= after.length; i++) {
    const run = i < after.length ? at(i) : -1;
    if (run === current) continue;
    if (current >= 0) out.push({ from: start, to: i, run: runs[current] });
    start = i;
    current = run;
  }
  return out;
}

const STANDARD_LABEL = /^\d+\.$/;

// Lists are indented by the page's style; what this file does differently is added to it
function itemCss(
  look: UnitLook,
  unit: Unit,
  number: number | null,
  outerLeft: number,
): string {
  const label = look.label?.trim();
  const own =
    Math.round(((look.left ?? outerLeft + 18) - outerLeft) * 100) / 100;
  const css = `margin-left:calc(${own}pt - var(--${unit.level ? "inner" : "list"}-indent));`;
  if (!label || (unit.ordered && STANDARD_LABEL.test(label))) return css;
  // Items may have been added above, so the number itself is counted again
  const text =
    number === null ? label : label.replace(/\d+(?=\D*$)/, String(number));
  return `${css}list-style-type:"${text.replace(/["\\\n;{}]/g, "")}\u2002"`;
}

function draw(doc: DocNode, shown: Shown): DecorationSet {
  if (!shown) return DecorationSet.empty;
  const places = new Map<JSONContent, number>();
  const json = jsonWithPlaces(doc, -1, places);
  const units: Unit[] = [];
  walkUnits(json, (unit) => units.push(unit));
  const numbers = itemNumbers(units);
  const out: Decoration[] = [];
  // Where the text of the last item of each list level starts
  const lefts: number[] = [];
  matchUnits(shown.units, units).forEach((match, t) => {
    const look = match && shown.looks[match.source];
    const unit = units[t];
    const pos = places.get(unit.node);
    if (!match || !look || pos === undefined) return;
    const node = doc.nodeAt(pos);
    if (!node) return;
    const end = pos + node.nodeSize;
    if (unit.kind === "table") {
      drawTable(node, pos, look, out);
      return;
    }
    if (!node.isTextblock) return;
    const isItem = unit.kind === "listItem";
    out.push(
      Decoration.node(pos, end, {
        style: unitCss(look, { indent: !isItem }),
        ...(look.pageBreak ? { class: "starts-page" } : {}),
        ...(look.label && !isItem ? { "data-label": look.label } : {}),
      }),
    );
    if (isItem) {
      const outerLeft = unit.level
        ? (lefts[unit.level - 1] ?? 18 * unit.level)
        : 0;
      lefts[unit.level] = look.left ?? outerLeft + 18;
      const css = itemCss(look, unit, numbers[t], outerLeft);
      const item = doc.nodeAt(pos - 1);
      if (item)
        out.push(
          Decoration.node(pos - 1, pos - 1 + item.nodeSize, { style: css }),
        );
    }
    if (look.runs?.length) {
      const before = shown.units[match.source].text;
      for (const { from, to, run } of runsOf(
        before,
        inlineText(unit.node),
        look.runs,
      )) {
        const style = textCss(run);
        if (style)
          out.push(Decoration.inline(pos + 1 + from, pos + 1 + to, { style }));
      }
    }
  });
  return DecorationSet.create(doc, out);
}

function drawTable(
  table: DocNode,
  pos: number,
  look: UnitLook,
  out: Decoration[],
) {
  if (look.border) {
    // Tables without lines still show faint ones, so their cells can be found
    const color = /^#[0-9a-f]{3,8}$/i.test(look.border)
      ? look.border
      : "rgb(0 0 0 / 0.1)";
    out.push(
      Decoration.node(pos, pos + table.nodeSize, {
        style: `--cell-border:${color}`,
      }),
    );
  }
  table.forEach((row, rowOffset, r) => {
    row.forEach((cell, cellOffset, c) => {
      const own = look.cells?.[r]?.[c];
      if (!own) return;
      const at = pos + 1 + rowOffset + 1 + cellOffset;
      const fill =
        own.fill && /^#[0-9a-f]{3,8}$/i.test(own.fill) ? own.fill : "";
      out.push(
        Decoration.node(at, at + cell.nodeSize, {
          style: `background-color:${fill || "transparent"}`,
        }),
      );
      cell.forEach((p, offset) => {
        const from = at + 1 + offset;
        out.push(
          Decoration.node(from, from + p.nodeSize, {
            style: unitCss(own, { indent: false }),
          }),
        );
      });
    });
  });
}

const ready = (layout: FileLayout | null | undefined): Shown =>
  layout
    ? { units: unitsOf(markdownToJson(layout.markdown)), looks: layout.looks }
    : null;

export function showFileLayout(view: EditorView, layout: FileLayout | null) {
  view.dispatch(view.state.tr.setMeta(lookKey, { layout } satisfies LookMeta));
}

export const OriginalLook = Extension.create({
  name: "originalLook",
  addProseMirrorPlugins() {
    return [
      new Plugin<LookState>({
        key: lookKey,
        state: {
          init: () => ({ shown: null, drawn: DecorationSet.empty }),
          apply(tr, state) {
            const meta = tr.getMeta(lookKey) as LookMeta | undefined;
            if (meta) {
              const shown = "layout" in meta ? ready(meta.layout) : state.shown;
              return { shown, drawn: draw(tr.doc, shown) };
            }
            if (!tr.docChanged || !state.shown) return state;
            return { ...state, drawn: state.drawn.map(tr.mapping, tr.doc) };
          },
        },
        // Looks move along while typing and are matched again after a short pause
        view(view) {
          let timer: ReturnType<typeof setTimeout> | null = null;
          return {
            update(_view, before) {
              if (
                before.doc.eq(view.state.doc) ||
                !lookKey.getState(view.state)?.shown
              ) {
                return;
              }
              if (timer) clearTimeout(timer);
              timer = setTimeout(() => {
                if (!view.isDestroyed)
                  view.dispatch(view.state.tr.setMeta(lookKey, {}));
              }, REDRAW_MS);
            },
            destroy() {
              if (timer) clearTimeout(timer);
            },
          };
        },
        props: { decorations: (state) => lookKey.getState(state)?.drawn },
      }),
    ];
  },
});
