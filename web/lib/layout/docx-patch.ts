import type { JSONContent } from "@tiptap/core";
import type { Element, Node as XmlNode } from "@xmldom/xmldom";
import { zipSync } from "fflate";
import { Donors } from "./docx-donors";
import { mainSection } from "./docx-sections";
import {
  type Drawing,
  type DocxSource,
  type SourceElement,
  type Token,
  cellParagraphs,
  cellSpan,
  continuesMerge,
  tableGrid,
  tokenText,
} from "./docx-source";
import {
  type Ctx,
  type ImageData,
  type ImageMap,
  type Run,
  PAGE_BREAK,
  TABLE_GAP,
  blockFromUnit,
  blockXml,
  changedRunProps,
  createWriter,
  imageSize,
  imageXml,
  runXml,
  runsFromInline,
  takeBreak,
  takeFloating,
} from "./docx-writer";
import {
  A,
  type Pkg,
  REL_LINK,
  R,
  W,
  WP,
  all,
  children,
  fragment,
  serialize,
  setParagraphProp,
  wAttr,
  writePart,
} from "./ooxml";
import {
  type Match,
  type Unit,
  commonPairs,
  inlineText,
  itemNumbers,
  mapCharacters,
  matchUnits,
  similarity,
  tableWidths,
  unitsOf,
} from "./units";

// Writes an edited document back into the Word file it came from. Everything that was not
// edited is copied from the file as it is, so only the edited words can look different.

type Char = { ch: string; marks: Run };

function charsOf(content: JSONContent[] | undefined): Char[] {
  return runsFromInline(content).flatMap((run) =>
    run.lineBreak
      ? [{ ch: "\n", marks: run }]
      : Array.from({ length: run.text.length }, (_, i) => ({
          ch: run.text[i],
          marks: run,
        })),
  );
}

type OutToken = {
  token: Token;
  // Text to write; null writes the token's object unchanged
  ch: string | null;
  before: Run | null;
  now: Run | null;
};

const NO_MARKS: Run = { text: "" };

// Lines the edited text up with the characters of the file
function editTokens(
  tokens: Token[],
  before: JSONContent[] | undefined,
  after: JSONContent[] | undefined,
): OutToken[] {
  const old = charsOf(before);
  const next = charsOf(after);
  const fileText = tokenText(tokens);
  const owner: number[] = [];
  tokens.forEach((t, i) => {
    for (let k = 0; k < t.text.length; k++) owner.push(i);
  });
  const oldText = old.map((c) => c.ch).join("");
  const nextText = next.map((c) => c.ch).join("");
  const toOld = mapCharacters(oldText, fileText);
  const marksAt = (i: number) => old[toOld[i]]?.marks ?? NO_MARKS;
  const map = mapCharacters(fileText, nextText);

  const out: OutToken[] = [];
  let lastToken = -1;
  const objectsUpTo = (index: number) => {
    for (let i = lastToken + 1; i < index; i++) {
      if (!tokens[i].text) {
        out.push({ token: tokens[i], ch: null, before: null, now: null });
      }
    }
  };
  // For replaced words: the file character whose look the new one takes
  const lookFor = (i: number): number => {
    let prev = i - 1;
    while (prev >= 0 && map[prev] < 0) prev -= 1;
    let following = i + 1;
    while (following < map.length && map[following] < 0) following += 1;
    const from = prev >= 0 ? map[prev] : -1;
    const to = following < map.length ? map[following] : fileText.length;
    for (let k = from + 1; k < to; k++) {
      if (fileText[k].trim() && !tokens[owner[k]].node) return k;
    }
    const near = from >= 0 ? from : to;
    return near < fileText.length ? near : -1;
  };

  for (let i = 0; i < next.length; i++) {
    const at = map[i];
    if (at >= 0) {
      const index = owner[at];
      const token = tokens[index];
      objectsUpTo(index);
      if (token.node) {
        // An equation or symbol stays an object only while all of its text is there
        const start = owner.indexOf(index);
        const whole =
          at === start &&
          Array.from({ length: token.text.length }).every(
            (_, k) => map[i + k] === start + k,
          );
        lastToken = Math.max(lastToken, index);
        if (whole) {
          out.push({ token, ch: null, before: null, now: null });
          i += token.text.length - 1;
          continue;
        }
        out.push({
          token: { ...token, node: undefined },
          ch: next[i].ch,
          before: NO_MARKS,
          now: next[i].marks,
        });
        continue;
      }
      lastToken = Math.max(lastToken, index);
      out.push({
        token,
        // Blanks keep the kind the file has, such as a tab
        ch:
          /\s/.test(token.text) && next[i].ch === " " ? token.text : next[i].ch,
        before: marksAt(at),
        now: next[i].marks,
      });
      continue;
    }
    const look = lookFor(i);
    const token = look >= 0 ? tokens[owner[look]] : null;
    out.push({
      token: {
        text: next[i].ch,
        run: token?.run ?? null,
        wrappers: token?.wrappers.filter((w) => w.localName !== "ins") ?? [],
      },
      ch: next[i].ch,
      before: look >= 0 ? marksAt(look) : NO_MARKS,
      now: next[i].marks,
    });
  }
  objectsUpTo(tokens.length);
  return out;
}

const markKey = (run: Run | null) =>
  run
    ? [
        run.bold,
        run.italic,
        run.underline,
        run.strike,
        run.code,
        run.sub,
        run.sup,
        run.link ?? "",
      ].join()
    : "";

class Patcher {
  private source: DocxSource;
  private ctx: Ctx;
  private donors: Donors;
  private out: Element[] = [];
  // What was written for each unit of the edited document
  readonly written = new Map<number, Element[]>();
  private current = -1;

  constructor(source: DocxSource, known: ImageMap) {
    this.source = source;
    // Pictures of the file itself never need to be fetched
    const images: ImageMap = new Map(known);
    source.units.forEach((unit, i) => {
      const owner = source.owners[i];
      const src = String(unit.node.attrs?.src ?? "");
      if (unit.kind !== "image" || images.has(src)) return;
      if (owner?.role.type !== "drawing") return;
      const drawing = source.elements[owner.element].drawings[owner.role.index];
      const data = readImage(source.pkg, drawing.imageKey ?? "");
      if (data) images.set(src, data);
    });
    this.ctx = createWriter({
      pkg: source.pkg,
      document: source.document,
      rels: source.rels,
      sectPr: mainSection(source),
      images,
    });
    this.donors = new Donors(source, this.ctx);
  }

  private parse(xml: string): Element[] {
    return fragment(xml, this.source.document);
  }

  // ---------- Paragraphs ----------

  // Writes a paragraph's tokens back as runs, reusing the file's run properties
  private rebuild(p: Element, tokens: OutToken[]): Element {
    const document = this.source.document;
    const copy = p.cloneNode(false) as Element;
    const pPr = children(p, W, "pPr")[0];
    if (pPr) copy.appendChild(pPr.cloneNode(true));

    let wrappers: Element[] = [];
    let parents: Element[] = [copy];
    const enter = (next: Element[]) => {
      let same = 0;
      while (
        same < next.length &&
        same < wrappers.length &&
        next[same] === wrappers[same]
      ) {
        same += 1;
      }
      parents = parents.slice(0, same + 1);
      for (const wrapper of next.slice(same)) {
        const el = wrapper.cloneNode(false) as Element;
        parents.at(-1)!.appendChild(el);
        parents.push(el);
      }
      wrappers = next;
    };
    // Links made or changed in the editor get a wrapper of their own
    const links = new Map<string, Element>();
    const linkFor = (href: string) => {
      let el = links.get(href);
      if (!el) {
        el = document.createElementNS(W, "w:hyperlink");
        if (href.startsWith("#"))
          el.setAttributeNS(W, "w:anchor", href.slice(1));
        else {
          el.setAttributeNS(
            R,
            "r:id",
            this.source.rels.addExternal(REL_LINK, href),
          );
        }
        links.set(href, el);
      }
      return el;
    };
    const wrappersOf = (t: OutToken): Element[] => {
      if (!t.now) return t.token.wrappers;
      if (t.now.link === t.before?.link) return t.token.wrappers;
      const others = t.token.wrappers.filter(
        (w) => w.localName !== "hyperlink",
      );
      return t.now.link ? [...others, linkFor(t.now.link)] : others;
    };

    for (let i = 0; i < tokens.length;) {
      const first = tokens[i];
      const { run, node } = first.token;
      enter(wrappersOf(first));
      const parent = parents.at(-1)!;
      if (first.ch === null) {
        if (!run) parent.appendChild(node!.cloneNode(true));
        else {
          const r = run.cloneNode(false) as Element;
          const rPr = children(run, W, "rPr")[0];
          if (rPr) r.appendChild(rPr.cloneNode(true));
          r.appendChild(node!.cloneNode(true));
          parent.appendChild(r);
        }
        i += 1;
        continue;
      }
      let text = "";
      const key = markKey(first.now) + markKey(first.before);
      const wrap = wrappersOf(first);
      while (
        i < tokens.length &&
        tokens[i].ch !== null &&
        tokens[i].token.run === run &&
        markKey(tokens[i].now) + markKey(tokens[i].before) === key &&
        sameList(wrappersOf(tokens[i]), wrap)
      ) {
        text += tokens[i].ch;
        i += 1;
      }
      const base = run ? (children(run, W, "rPr")[0] ?? null) : null;
      const rPr = changedRunProps(base, first.before ?? {}, first.now ?? {});
      text.split("\n").forEach((line, k) => {
        const pieces = [
          ...(k ? [runXml({ text: "", lineBreak: true }, null)] : []),
          ...(line ? [runXml({ text: line }, null)] : []),
        ];
        for (const xml of pieces) {
          const el = this.parse(xml.replace("<w:r>", `<w:r>${rPr}`))[0];
          parent.appendChild(el);
        }
      });
    }
    return copy;
  }

  private untouched(tokens: Token[]): OutToken[] {
    const out: OutToken[] = [];
    for (const token of tokens) {
      if (token.node) out.push({ token, ch: null, before: null, now: null });
      else out.push({ token, ch: token.text, before: null, now: null });
    }
    return out;
  }

  private setAlign(p: Element, before: JSONContent, after: JSONContent) {
    const was = before.attrs?.textAlign ?? "left";
    const now = after.attrs?.textAlign ?? "left";
    if (was === now) return;
    const jc = now === "justify" ? "both" : now;
    setParagraphProp(p, "jc", `<w:jc w:val="${jc}"/>`);
  }

  // Changes only a picture's size, or returns null when it needs to be placed anew
  private resizeDrawing(drawing: Drawing, unit: Unit): Element | null {
    const width = Number(unit.node.attrs?.width) || drawing.width;
    if ((unit.node.attrs?.align ?? "center") !== drawing.align) return null;
    const node = drawing.node.cloneNode(true) as Element;
    if (!width || !drawing.width) return node;
    const scale = width / drawing.width;
    if (Math.abs(width - drawing.width) < 1) return node;
    const extents = [
      ...all(node, WP, "extent"),
      ...all(node, A, "ext").filter((e) => e.getAttribute("cx")),
    ];
    if (!extents.length) return null;
    for (const e of extents) {
      for (const side of ["cx", "cy"]) {
        const v = Number(e.getAttribute(side)) || 0;
        e.setAttribute(side, String(Math.max(1, Math.round(v * scale))));
      }
    }
    return node;
  }

  // A paragraph of the file whose text or pictures were edited. Parts missing from `kept`
  // were deleted.
  private patchParagraph(
    element: SourceElement,
    kept: Array<{
      role: SourceElement["roles"][number];
      unit: Unit;
      source: Unit;
    }>,
  ): Element[] {
    const p = element.nodes[0];
    const text = kept.find((k) => k.role.type === "text");
    const hadText = element.roles.some((r) => r.type === "text");
    const drawings = new Map<number, Unit>();
    let breaks = 0;
    for (const k of kept) {
      if (k.role.type === "drawing") drawings.set(k.role.index, k.unit);
      if (k.role.type === "pageBreak") breaks += 1;
    }
    const reshaped =
      !!text &&
      (text.unit.kind !== text.source.kind ||
        text.unit.level !== text.source.level ||
        text.unit.ordered !== text.source.ordered);

    const placedAnew: Element[] = [];
    // A picture that stands alone only needs its paragraph realigned
    const only = !hadText && element.drawings.length === 1;
    let align: string | null = null;
    const tokens: Token[] = [];
    for (const token of element.tokens) {
      if (token.pageBreak) {
        if (breaks-- > 0) tokens.push(token);
        continue;
      }
      if (token.drawing === undefined) {
        tokens.push(token);
        continue;
      }
      const drawing = element.drawings[token.drawing];
      // Objects that were never shown in the editor can't be deleted there
      const shown = element.roles.some(
        (r) => r.type === "drawing" && r.index === token.drawing,
      );
      const unit = drawings.get(token.drawing);
      if (!unit) {
        if (!shown) tokens.push(token);
        continue;
      }
      if (unit.kind === "keptObject") {
        tokens.push(token);
        continue;
      }
      const side = unit.node.attrs?.align ?? "center";
      const node =
        only && !drawing.floating && !String(side).startsWith("wrap")
          ? this.resizeDrawing({ ...drawing, align: side }, unit)
          : this.resizeDrawing(drawing, unit);
      if (node) {
        tokens.push({ ...token, node });
        if (only && side !== drawing.align) align = side;
      } else {
        const block = blockFromUnit(unit);
        if (block?.kind === "image") {
          placedAnew.push(...this.parse(imageXml(block, this.ctx)));
        }
      }
    }

    let edited: OutToken[];
    if (
      !hadText ||
      (text && !reshaped && text.unit.signature === text.source.signature)
    ) {
      edited = this.untouched(tokens);
    } else if (text && !reshaped) {
      edited = editTokens(
        tokens,
        text.source.node.content,
        text.unit.node.content,
      );
    } else {
      // The text went away or became something else; what stands beside it stays
      edited = this.untouched(
        tokens.filter((t) => t.drawing !== undefined || t.pageBreak),
      );
    }
    const out = [...placedAnew];
    const empty = edited.length === 0;
    if (
      !empty ||
      (text && !reshaped) ||
      (!text && !hadText && !placedAnew.length)
    ) {
      const copy = this.rebuild(p, edited);
      if (text && !reshaped)
        this.setAlign(copy, text.source.node, text.unit.node);
      if (align) setParagraphProp(copy, "jc", `<w:jc w:val="${align}"/>`);
      out.push(copy);
    } else {
      out.push(...this.sectionOnly(p));
    }
    return out;
  }

  // Page setup hangs on the last paragraph of a section, so it outlives that paragraph
  private sectionOnly(p: Element): Element[] {
    const pPr = children(p, W, "pPr")[0];
    const sect = pPr && children(pPr, W, "sectPr")[0];
    if (!sect) return [];
    const el = this.parse("<w:p><w:pPr/></w:p>")[0];
    children(el, W, "pPr")[0].appendChild(sect.cloneNode(true));
    return [el];
  }

  // ---------- Tables ----------

  private setCellText(tc: Element, target: JSONContent, source?: JSONContent) {
    const paragraphs = cellParagraphs(tc);
    const next = target.content?.length
      ? target.content
      : [{ type: "paragraph" }];
    const before = source?.content ?? [];
    let last: Element | null = null;
    next.forEach((node, i) => {
      const p = paragraphs[i];
      if (p) {
        const same =
          before[i] &&
          JSON.stringify(before[i].content ?? []) ===
            JSON.stringify(node.content ?? []) &&
          (before[i].attrs?.textAlign ?? "left") ===
            (node.attrs?.textAlign ?? "left");
        if (same) {
          last = p;
          return;
        }
        const { tokens } = this.source.read(p);
        const copy = this.rebuild(
          p,
          editTokens(tokens, before[i]?.content, node.content),
        );
        if (before[i]) this.setAlign(copy, before[i], node);
        p.parentNode!.replaceChild(copy, p);
        last = copy;
        return;
      }
      // One more line than the cell had: it looks like the line above
      const model: Element =
        last ?? paragraphs.at(-1) ?? this.parse("<w:p/>")[0];
      const run = all(model, W, "r")[0] ?? null;
      const copy = this.rebuild(
        model,
        charsOf(node.content).map((c) => ({
          token: { text: c.ch, run, wrappers: [] },
          ch: c.ch,
          before: null,
          now: c.marks,
        })),
      );
      if (last?.parentNode) {
        last.parentNode.insertBefore(copy, last.nextSibling);
      } else tc.appendChild(copy);
      last = copy;
    });
    for (const extra of paragraphs.slice(next.length)) {
      extra.parentNode?.removeChild(extra);
    }
  }

  private patchTable(tbl: Element, source: Unit, target: Unit): Element[] {
    const before = source.node.content ?? [];
    const after = target.node.content ?? [];
    const spanOf = (cell: JSONContent) => Number(cell.attrs?.colspan) || 1;
    const columns = (rows: JSONContent[]) =>
      Math.max(
        0,
        ...rows.map((r) =>
          (r.content ?? []).reduce((n, c) => n + spanOf(c), 0),
        ),
      );
    const merged = (rows: JSONContent[]) =>
      rows.some((r) =>
        (r.content ?? []).some(
          (c) => spanOf(c) > 1 || (Number(c.attrs?.rowspan) || 1) > 1,
        ),
      );
    const copy = tbl.cloneNode(true) as Element;
    const grid = tableGrid(copy);
    const rowOf = (cells: (typeof grid)[number]): Element | null => {
      let el: Element | null = cells[0]?.tc ?? null;
      while (el && el.localName !== "tr") el = el.parentNode as Element | null;
      return el;
    };
    const oldCols = columns(before);
    const newCols = columns(after);
    const sameColumns = oldCols === newCols;
    if (
      grid.length !== before.length ||
      (!sameColumns && merged([...before, ...after]))
    ) {
      return this.newTable(target, tbl);
    }

    // Which old column each new one comes from
    const columnText = (rows: JSONContent[], c: number) =>
      rows.map((r) => inlineText(r.content?.[c])).join("\n");
    const columnMap: number[] = sameColumns
      ? Array.from({ length: newCols }, (_, i) => i)
      : Array(newCols).fill(-1);
    if (!sameColumns) {
      const names = (rows: JSONContent[], n: number) =>
        Array.from({ length: n }, (_, c) => columnText(rows, c));
      for (const [s, t] of commonPairs(
        names(before, oldCols),
        names(after, newCols),
        (x, y) => x === y || (!!x.trim() && similarity(x, y) > 0.6),
      )) {
        columnMap[t] = s;
      }
    }

    const signature = (row: JSONContent) =>
      JSON.stringify(
        (row.content ?? []).map((c) => [
          spanOf(c),
          Number(c.attrs?.rowspan) || 1,
          (c.content ?? []).map((p) => [
            p.attrs?.textAlign ?? "left",
            p.content ?? [],
          ]),
        ]),
      );
    const rowText = (row: JSONContent) =>
      (row.content ?? []).map(inlineText).join(" ");
    const rowMap: number[] = Array(after.length).fill(-1);
    const oldSignatures = before.map(signature);
    const newSignatures = after.map(signature);
    for (const [s, t] of commonPairs(
      oldSignatures,
      newSignatures,
      (x, y) => x === y,
    )) {
      rowMap[t] = s;
    }
    // Rows edited in place sit between the same unchanged neighbours
    let from = 0;
    for (let t = 0; t <= after.length;) {
      if (t < after.length && rowMap[t] >= 0) {
        from = rowMap[t] + 1;
        t += 1;
        continue;
      }
      let end = t;
      while (end < after.length && rowMap[end] < 0) end += 1;
      const to = end < after.length ? rowMap[end] : before.length;
      const gap = Array.from(
        { length: Math.max(0, to - from) },
        (_, i) => from + i,
      );
      if (gap.length === end - t) gap.forEach((s, i) => (rowMap[t + i] = s));
      else {
        let start = 0;
        for (let k = t; k < end; k++) {
          const hit = gap.findIndex(
            (s, i) =>
              i >= start &&
              similarity(rowText(before[s]), rowText(after[k])) >= 0.5,
          );
          if (hit >= 0) {
            rowMap[k] = gap[hit];
            start = hit + 1;
          }
        }
      }
      from = to;
      t = end + 1;
      if (end < after.length) from = rowMap[end] + 1;
    }

    const parent = rowOf(grid[0] ?? [])?.parentNode as Element | null;
    if (!parent) return this.newTable(target, tbl);
    const rows: Element[] = [];
    for (let t = 0; t < after.length; t++) {
      const known = rowMap[t] >= 0;
      let s = rowMap[t];
      if (!known) {
        // A new row looks like the body row next to it
        const above = rowMap.slice(0, t).findLast((x) => x > 0);
        const below = rowMap.slice(t + 1).find((x) => x > 0);
        s = above ?? below ?? before.length - 1;
      }
      const tr = rowOf(grid[s]);
      if (!tr) continue;
      const row = (
        known && !rows.includes(tr) ? tr : tr.cloneNode(true)
      ) as Element;
      const everyCell = tableRowCells(row);
      const cells = everyCell.filter((c) => known || !continuesMerge(c));
      // Cells hidden under a merged one have no place in the editor
      const visible =
        known && s > 0 ? everyCell.filter((c) => !continuesMerge(c)) : cells;
      const wanted = after[t].content ?? [];
      const old = known ? (before[s].content ?? []) : [];
      if (!known) {
        for (const c of cells) {
          const tcPr = children(c, W, "tcPr")[0];
          for (const m of tcPr ? children(tcPr, W, "vMerge") : [])
            tcPr.removeChild(m);
        }
      }
      if (sameColumns && visible.length === wanted.length) {
        wanted.forEach((cell, i) => this.setCellText(visible[i], cell, old[i]));
      } else if (!merged(after) && !merged(before)) {
        const originals = visible.map((c) => c.cloneNode(true) as Element);
        const holder = visible[0]?.parentNode as Element;
        for (const c of visible) c.parentNode?.removeChild(c);
        wanted.forEach((cell, i) => {
          const sourceCol = sameColumns ? i : columnMap[i];
          const model =
            originals[
              sourceCol >= 0
                ? sourceCol
                : Math.min(Math.max(0, i - 1), originals.length - 1)
            ];
          const tc = model.cloneNode(true) as Element;
          this.setCellText(
            tc,
            cell,
            sourceCol >= 0 ? old[sourceCol] : undefined,
          );
          holder.appendChild(tc);
        });
      } else {
        return this.newTable(target, tbl);
      }
      rows.push(row);
    }
    const keep = new Set(rows);
    const olds = grid.map(rowOf).filter((r): r is Element => !!r);
    const anchor = olds.at(-1)?.nextSibling ?? null;
    for (const r of olds) if (!keep.has(r)) r.parentNode?.removeChild(r);
    for (const r of rows) parent.insertBefore(r, anchor);

    this.setWidths(copy, source.node, target.node, columnMap);
    return [copy];
  }

  // Applies column widths changed in the editor, or shares the width when columns were added
  private setWidths(
    tbl: Element,
    before: JSONContent,
    after: JSONContent,
    columnMap: number[],
  ) {
    const gridEl = children(tbl, W, "tblGrid")[0];
    if (!gridEl) return;
    const old = children(gridEl, W, "gridCol").map(
      (c) => Number(wAttr(c, "w")) || 0,
    );
    const px = tableWidths(after);
    const was = tableWidths(before);
    const sameCount = columnMap.length === old.length;
    if (sameCount && (!px.length || px.join() === was.join())) return;
    let widths: number[];
    if (sameCount && px.length === old.length) {
      widths = px.map((w, i) => (w === was[i] ? old[i] : w * 15));
    } else {
      const total = old.reduce((x, y) => x + y, 0);
      const raw = columnMap.map((s) =>
        s >= 0 ? old[s] : total / columnMap.length,
      );
      const sum = raw.reduce((x, y) => x + y, 0) || 1;
      widths = raw.map((w) => Math.round((w / sum) * total));
    }
    const grid = this.parse(
      `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${Math.round(w)}"/>`).join("")}</w:tblGrid>`,
    )[0];
    tbl.replaceChild(grid, gridEl);
    for (const row of tableGrid(tbl)) {
      let c = 0;
      for (const { tc } of row) {
        const span = cellSpan(tc);
        const width = widths.slice(c, c + span).reduce((x, y) => x + y, 0);
        c += span;
        const tcPr = children(tc, W, "tcPr")[0];
        const tcW = tcPr && children(tcPr, W, "tcW")[0];
        if (!tcW) continue;
        tcW.setAttributeNS(W, "w:w", String(Math.round(width)));
        tcW.setAttributeNS(W, "w:type", "dxa");
      }
    }
  }

  // A table that can't be matched cell by cell is written anew in the file's table style
  private newTable(unit: Unit, model: Element | null): Element[] {
    const block = blockFromUnit(unit);
    if (block?.kind !== "table") return [];
    const nodes = this.parse(blockXml(block, this.ctx));
    const table = nodes.find((n) => n.localName === "tbl");
    const props = table && children(table, W, "tblPr")[0];
    const from = model && children(model, W, "tblPr")[0];
    if (table && props && from) {
      const next = from.cloneNode(true) as Element;
      for (const local of ["tblW", "tblLayout", "tblpPr"]) {
        for (const el of children(next, W, local)) next.removeChild(el);
      }
      const width = children(props, W, "tblW")[0];
      const before = (Array.from(next.childNodes) as Element[]).find(
        (n) =>
          ![
            "tblStyle",
            "tblOverlap",
            "bidiVisual",
            "tblStyleRowBandSize",
            "tblStyleColBandSize",
          ].includes(n.localName ?? ""),
      );
      if (width) next.insertBefore(width.cloneNode(true), before ?? null);
      table.replaceChild(next, props);
    }
    return nodes;
  }

  // ---------- Whole document ----------

  // Pictures and page breaks waiting for the next paragraph go onto it
  private emit(nodes: Element[]) {
    const first = nodes[0];
    if (!first) return;
    if (this.ctx.breakBefore) {
      takeBreak(this.ctx);
      if (first.localName === "p") {
        setParagraphProp(first, "pageBreakBefore", "<w:pageBreakBefore/>");
      } else this.out.push(...this.parse(PAGE_BREAK));
    }
    const floating = takeFloating(this.ctx);
    if (floating) {
      if (first.localName === "p") {
        const pPr = children(first, W, "pPr")[0];
        const place = pPr ? pPr.nextSibling : first.firstChild;
        for (const run of this.parse(floating)) first.insertBefore(run, place);
      } else this.out.push(...this.parse(`<w:p>${floating}</w:p>`));
    }
    this.out.push(...nodes);
    if (this.current >= 0) {
      this.written.set(this.current, [
        ...(this.written.get(this.current) ?? []),
        ...nodes,
      ]);
    }
  }

  private keptByRef(ref: number): Element[] {
    const { units, owners, elements } = this.source;
    const i = units.findIndex(
      (u) => u.kind === "keptObject" && Number(u.node.attrs?.ref) === ref,
    );
    const owner = owners[i];
    if (!owner) return [];
    const element = elements[owner.element];
    if (owner.role.type !== "drawing") return this.copyWhole(element);
    return this.drawingAlone(element, owner.role.index);
  }

  private copyWhole(element: SourceElement): Element[] {
    return element.nodes.map((n) => {
      const copy = n.cloneNode(true) as Element;
      if (copy.localName === "p") setParagraphProp(copy, "sectPr", null);
      return copy;
    });
  }

  private drawingAlone(element: SourceElement, index: number): Element[] {
    const token = element.tokens.find((t) => t.drawing === index)!;
    const copy = this.rebuild(element.nodes[0], this.untouched([token]));
    setParagraphProp(copy, "sectPr", null);
    return [copy];
  }

  // A unit of the file that now stands somewhere else
  private moved(unit: Unit, match: Match): Element[] {
    const owner = this.source.owners[match.source];
    if (!owner) return [];
    const element = this.source.elements[owner.element];
    if (owner.role.type === "drawing") {
      const { index } = owner.role;
      const drawing = element.drawings[index];
      const block = blockFromUnit(unit);
      if (match.exact || !block || block.kind !== "image") {
        return this.drawingAlone(element, index);
      }
      const node = this.resizeDrawing(drawing, unit);
      if (node) {
        const token = element.tokens.find((t) => t.drawing === index)!;
        return [
          this.rebuild(element.nodes[0], this.untouched([{ ...token, node }])),
        ];
      }
      return this.parse(imageXml(block, this.ctx));
    }
    if (element.units.length <= 1 || owner.role.type === "whole") {
      return this.copyWhole(element);
    }
    const copy = this.rebuild(
      element.nodes[0],
      this.untouched(
        element.tokens.filter((t) => t.drawing === undefined && !t.pageBreak),
      ),
    );
    setParagraphProp(copy, "sectPr", null);
    return [copy];
  }

  run(target: Unit[], matches: Array<Match | null>) {
    const { elements, owners, units, body } = this.source;
    const groups = new Map<number, number[]>();
    matches.forEach((m, t) => {
      const owner = m && !m.moved ? owners[m.source] : null;
      if (owner) {
        groups.set(owner.element, [...(groups.get(owner.element) ?? []), t]);
      }
    });
    let next = 0;
    // Parts the editor never showed stay where they are
    const passTo = (index: number) => {
      for (; next < index; next++) {
        const element = elements[next];
        if (!element.units.length) this.emit(element.nodes);
        else if (!groups.has(next) && element.kind === "paragraph") {
          this.emit(this.sectionOnly(element.nodes[0]));
        }
      }
    };
    // List items of the file by the list they are in now
    const listMembers = new Map<number, number[]>();
    matches.forEach((m, t) => {
      if (m && !m.moved && target[t].kind === "listItem") {
        if (units[m.source].kind === "listItem") {
          const { listId } = target[t];
          listMembers.set(listId, [
            ...(listMembers.get(listId) ?? []),
            m.source,
          ]);
        }
      }
    });

    let near = 0;
    target.forEach((unit, t) => {
      this.current = t;
      const match = matches[t];
      const owner = match ? owners[match.source] : null;
      if (match && owner && !match.moved) {
        near = match.source;
        if (owner.element < next) return;
        this.current = -1;
        passTo(owner.element);
        this.current = t;
        next = owner.element + 1;
        this.emit(
          this.element(
            owner.element,
            groups.get(owner.element)!,
            target,
            matches,
          ),
        );
        const reshaped = groups
          .get(owner.element)!
          .find((i) => isReshaped(target[i], matches[i], units));
        if (reshaped !== undefined) {
          this.emit(this.create(target[reshaped], near, listMembers));
        }
        return;
      }
      if (match && owner) {
        this.emit(this.moved(unit, match));
        return;
      }
      if (unit.kind === "pageBreak") {
        if (this.ctx.breakBefore) this.out.push(...this.parse(PAGE_BREAK));
        this.ctx.breakBefore = true;
        return;
      }
      this.emit(this.create(unit, near, listMembers));
      if (unit.kind === "table") {
        const after = target[t + 1];
        if (!after || after.kind !== "paragraph" || after.text.trim()) {
          this.out.push(...this.parse(TABLE_GAP));
        }
      }
    });
    this.current = -1;
    passTo(elements.length);
    const left = takeFloating(this.ctx);
    if (left) this.out.push(...this.parse(`<w:p>${left}</w:p>`));
    if (takeBreak(this.ctx)) this.out.push(...this.parse(PAGE_BREAK));

    const sectPr = children(body, W, "sectPr")[0] ?? null;
    for (const child of Array.from(body.childNodes) as XmlNode[]) {
      if (child !== sectPr) body.removeChild(child);
    }
    for (const node of this.out) body.insertBefore(node, sectPr);
  }

  private create(
    unit: Unit,
    near: number,
    lists: Map<number, number[]>,
  ): Element[] {
    if (unit.kind === "keptObject") {
      return this.keptByRef(Number(unit.node.attrs?.ref));
    }
    if (unit.kind === "table") {
      const model = this.source.elements.find((e) => e.kind === "table");
      return this.newTable(unit, model?.nodes[0] ?? null);
    }
    if (unit.kind === "image" || unit.kind === "code" || unit.kind === "rule") {
      const block = blockFromUnit(unit);
      return block ? this.parse(blockXml(block, this.ctx)) : [];
    }
    // The item just above, or the first one when it was added at the top of a list
    const members = lists.get(unit.listId) ?? [];
    const sibling = members.findLast((s) => s <= near) ?? members[0] ?? null;
    return this.donors.write(unit, near, sibling);
  }

  private element(
    index: number,
    group: number[],
    target: Unit[],
    matches: Array<Match | null>,
  ): Element[] {
    const element = this.source.elements[index];
    const { units, owners } = this.source;
    const exact =
      group.length === element.units.length &&
      group.every((t) => matches[t]!.exact);
    if (exact || element.kind === "kept") return element.nodes;
    if (element.kind === "table") {
      return this.patchTable(
        element.nodes[0],
        units[element.units[0]],
        target[group[0]],
      );
    }
    return this.patchParagraph(
      element,
      group.map((t) => ({
        role: owners[matches[t]!.source]!.role,
        unit: target[t],
        source: units[matches[t]!.source],
      })),
    );
  }

  // Leaves only the given blocks in the file, each on a tall page of its own
  isolate(
    blocks: Array<{
      nodes: Element[];
      width: number;
      left: number;
      right: number;
      number?: number | null;
    }>,
  ) {
    const { body } = this.source;
    for (const child of Array.from(body.childNodes) as XmlNode[]) {
      body.removeChild(child);
    }
    const section = (b: (typeof blocks)[number]) =>
      `<w:sectPr><w:pgSz w:w="${Math.round(b.width * 20)}" w:h="31680"/><w:pgMar w:top="720" w:right="${Math.round(b.right * 20)}" w:bottom="720" w:left="${Math.round(b.left * 20)}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
    blocks.forEach((block, i) => {
      for (const node of block.nodes) {
        const copy = node.cloneNode(true) as Element;
        if (copy.localName === "p") {
          setParagraphProp(copy, "sectPr", null);
          setParagraphProp(copy, "pageBreakBefore", null);
          if (block.number) this.renumber(copy, block.number);
        }
        body.appendChild(copy);
      }
      if (i + 1 < blocks.length) {
        body.appendChild(
          this.parse(
            `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>${section(block)}</w:pPr></w:p>`,
          )[0],
        );
      } else {
        body.appendChild(
          this.parse(
            `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>`,
          )[0],
        );
        body.appendChild(this.parse(section(block))[0]);
      }
    });
  }

  // A list item standing alone still has to show the number it has in its list
  private renumber(p: Element, number: number) {
    const pPr = children(p, W, "pPr")[0];
    const numPr = pPr && children(pPr, W, "numPr")[0];
    const numId = numPr && children(numPr, W, "numId")[0];
    if (!numId) return;
    const level = children(numPr, W, "ilvl")[0];
    const id = this.ctx.numbering.restarted(
      Number(wAttr(numId, "val")),
      Number(level ? wAttr(level, "val") : 0) || 0,
      number,
    );
    numId.setAttributeNS(W, "w:val", String(id));
  }

  save(): Uint8Array {
    const { pkg, document, rels } = this.source;
    this.ctx.numbering.save();
    writePart(pkg, "word/document.xml", serialize(document));
    writePart(pkg, "word/_rels/document.xml.rels", serialize(rels.doc));
    return zipSync(pkg, { level: 6 });
  }
}

function readImage(pkg: Pkg, path: string): ImageData | null {
  const type = path.match(/\.(png|jpe?g|gif)$/i)?.[1].toLowerCase();
  const bytes = pkg[path];
  if (!type || !bytes) return null;
  const ext = type === "jpg" ? "jpeg" : (type as ImageData["ext"]);
  const [width, height] = imageSize(bytes, ext) ?? [600, 400];
  return { bytes, ext, width, height };
}

function sameList<T>(a: T[], b: T[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

function tableRowCells(tr: Element): Element[] {
  const out: Element[] = [];
  const visit = (el: Element) => {
    for (const c of Array.from(el.childNodes) as Element[]) {
      if (c.nodeType !== 1) continue;
      if (c.localName === "tc") out.push(c);
      else if (c.localName === "sdt" || c.localName === "sdtContent") visit(c);
    }
  };
  visit(tr);
  return out;
}

// Text that became another kind of block, such as a paragraph turned into a heading
function isReshaped(unit: Unit, match: Match | null, units: Unit[]): boolean {
  if (!match || match.exact) return false;
  const source = units[match.source];
  if (
    ["image", "table", "keptObject", "pageBreak", "rule"].includes(unit.kind)
  ) {
    return false;
  }
  return (
    source.kind !== unit.kind ||
    source.level !== unit.level ||
    source.ordered !== unit.ordered
  );
}

// True when an edited document is still the same as the file it came from
export function isUnchanged(source: Unit[], target: Unit[]): boolean {
  return (
    source.length === target.length &&
    source.every((u, i) => u.signature === target[i].signature)
  );
}

// Edited or new units as a Word file with one unit per page, in the look the document gives
// them. Used to redraw only those parts of a PDF.
export function blocksDocx(params: {
  source: DocxSource;
  target: Unit[];
  images: ImageMap;
  blocks: Array<{
    unit: number;
    // One cell of a table instead of the whole unit
    cell?: { row: number; column: number };
    width: number;
    left: number;
    right: number;
  }>;
}): Uint8Array {
  const patcher = new Patcher(params.source, params.images);
  patcher.run(params.target, matchUnits(params.source.units, params.target));
  const numbers = itemNumbers(params.target);
  patcher.isolate(
    params.blocks.map(({ unit, cell, ...page }) => {
      const nodes = patcher.written.get(unit) ?? [];
      const table = nodes.find((n) => n.localName === "tbl");
      if (!cell || !table) return { nodes, ...page, number: numbers[unit] };
      const tc = tableGrid(table)[cell.row]?.filter(
        (c) => !continuesMerge(c.tc),
      )[cell.column];
      return { nodes: tc?.paragraphs ?? [], ...page };
    }),
  );
  return patcher.save();
}

export function patchDocx(params: {
  source: DocxSource;
  bytes: Uint8Array;
  content: JSONContent;
  images: ImageMap;
  // This many units at the start stand for the file's own first ones, whatever they say now
  fixed?: number;
}): Uint8Array {
  const { source, fixed = 0 } = params;
  const target = unitsOf(params.content);
  if (isUnchanged(source.units, target)) return params.bytes;
  const patcher = new Patcher(source, params.images);
  const matches: Array<Match | null> = [
    ...target.slice(0, fixed).map((unit, i) => ({
      source: i,
      exact: unit.signature === source.units[i].signature,
      moved: false,
    })),
    ...matchUnits(source.units.slice(fixed), target.slice(fixed)).map(
      (m) => m && { ...m, source: m.source + fixed },
    ),
  ];
  patcher.run(target, matches);
  return patcher.save();
}
