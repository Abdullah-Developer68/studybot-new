import type { JSONContent } from "@tiptap/core";
import { OfficeParser, type OfficeContentNode } from "officeparser";
import type {
  CellLook,
  DocumentLayout,
  RunLook,
  TextLook,
  UnitLook,
} from "@/types/layout";
import { fontFamily } from "./fonts";
import {
  type ListItem,
  alignRuns,
  buildLists,
  toMarkdownUnits,
} from "./import-json";
import {
  type OpenPdf,
  type PdfBox,
  type PdfText,
  type Raster,
  openPdf,
} from "./pdf-pages";
import { type Unit, mapCharacters } from "./units";

// Reads a PDF as editor content while remembering where every paragraph, table and picture
// stands on its page. officeparser reads the text and its structure; the drawn page adds what
// a PDF doesn't say: colours, underlines, figures made of lines, and the order of columns.

const SCALE = 2;

export type PdfLine = {
  baseline: number;
  top: number;
  bottom: number;
  x0: number;
  x1: number;
};

export type PdfCell = { x0: number; x1: number; lines: PdfLine[] };

export type PdfRegion = PdfBox & {
  page: number;
  lines: PdfLine[];
  // Tables: where each cell's text stands
  cells?: PdfCell[][];
};

// Text runs down the columns of a band, then on to the next band
export type PdfColumn = { x0: number; x1: number; units: number[] };
export type PdfBand = { top: number; bottom: number; columns: PdfColumn[] };
export type PdfPage = { width: number; height: number; bands: PdfBand[] };

export type PdfSource = {
  pages: PdfPage[];
  units: Unit[];
  regions: Array<PdfRegion | null>;
  looks: UnitLook[];
  markdown: string;
  pictures: Map<string, Buffer>;
  // Where body text stands on a page
  area: PdfBox;
  headers: RunningLine[];
  footers: RunningLine[];
};

// A line repeated at the top or bottom of the pages
export type RunningLine = {
  baseline: number;
  top: number;
  bottom: number;
  parts: Array<
    TextLook & { text: string; x: number; x1: number; pageNumber: boolean }
  >;
};

type Piece = {
  box: PdfBox;
  lines: PdfLine[];
  node: JSONContent;
  list?: ListItem["info"];
  look: UnitLook;
  text: string;
  cells?: PdfCell[][];
  // Place in officeparser's reading order
  order: number;
};

type Bounds = {
  x: number;
  y: number;
  width: number;
  height: number;
  baseline?: number;
};

type AstText = {
  text: string;
  bounds: Bounds;
  font?: string;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  sub?: boolean;
  sup?: boolean;
  link?: string;
};

const boundsOf = (node: OfficeContentNode) =>
  (node as { bounds?: Bounds }).bounds;

const toBox = (b: Bounds): PdfBox => ({
  x0: b.x,
  y0: b.y,
  x1: b.x + b.width,
  y1: b.y + b.height,
});

const union = (boxes: PdfBox[]): PdfBox => ({
  x0: Math.min(...boxes.map((b) => b.x0)),
  y0: Math.min(...boxes.map((b) => b.y0)),
  x1: Math.max(...boxes.map((b) => b.x1)),
  y1: Math.max(...boxes.map((b) => b.y1)),
});

const median = (values: number[]) => {
  const v = [...values].sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : 0;
};

const round = (n: number) => Math.round(n * 100) / 100;

function textsOf(node: OfficeContentNode): AstText[] {
  const out: AstText[] = [];
  const visit = (n: OfficeContentNode) => {
    if (n.type === "text" || n.type === "code") {
      const bounds = boundsOf(n);
      if (!n.text || !bounds) return;
      const f = (n.formatting ?? {}) as Record<string, unknown>;
      out.push({
        text: n.text,
        bounds,
        font: fontFamily(f.font as string | undefined),
        size: Number.parseFloat(String(f.size ?? "")) || undefined,
        bold: !!f.bold,
        italic: !!f.italic,
        sub: !!f.subscript,
        sup: !!f.superscript,
        link: (n.metadata as { link?: string } | undefined)?.link,
      });
      return;
    }
    n.children?.forEach(visit);
  };
  visit(node);
  return out;
}

// ---------- One page ----------

class PageReader {
  pieces: Piece[] = [];
  private texts: PdfText[];
  private raster: Raster;
  private claimed = new Set<PdfText>();

  constructor(texts: PdfText[], raster: Raster) {
    this.texts = texts;
    this.raster = raster;
  }

  // True when a dark line runs under (or through) a stretch of text
  private ruled(x0: number, x1: number, y0: number, y1: number): boolean {
    const { data, width, height } = this.raster;
    const from = Math.round(x0 * SCALE) + 1;
    const to = Math.round(x1 * SCALE) - 1;
    if (to - from < 4) return false;
    for (let y = Math.round(y0 * SCALE); y <= Math.round(y1 * SCALE); y++) {
      if (y < 0 || y >= height) continue;
      let dark = 0;
      for (let x = from; x < to && x < width; x++) {
        const i = (y * width + x) * 4;
        if (data[i] + data[i + 1] + data[i + 2] < 560) dark += 1;
      }
      if (dark >= (to - from) * 0.97) return true;
    }
    return false;
  }

  // Text of the page inside a box on one baseline, with colours and lines under it
  private under(t: AstText) {
    const base = t.bounds.baseline ?? t.bounds.y + t.bounds.height;
    const hits = this.texts.filter(
      (p) =>
        Math.abs(p.baseline - base) < 1 &&
        p.x + p.width > t.bounds.x - 0.5 &&
        p.x < t.bounds.x + t.bounds.width + 0.5,
    );
    for (const h of hits) this.claimed.add(h);
    const chars: Array<{ color: string; underline: boolean; strike: boolean }> =
      [];
    let text = "";
    for (const h of hits.sort((a, b) => a.x - b.x)) {
      const underline =
        !!h.text.trim() &&
        this.ruled(
          h.x,
          h.x + h.width,
          h.baseline + 0.04 * h.size,
          h.baseline + 0.22 * h.size,
        ) &&
        // A table line or a rule reaches further than the words above it
        !this.ruled(
          h.x - 8,
          h.x,
          h.baseline + 0.04 * h.size,
          h.baseline + 0.22 * h.size,
        );
      const strike =
        h.text.trim().length > 1 &&
        this.ruled(
          h.x,
          h.x + h.width,
          h.baseline - 0.34 * h.size,
          h.baseline - 0.2 * h.size,
        );
      text += h.text;
      h.colors.forEach((color) => chars.push({ color, underline, strike }));
    }
    const map = mapCharacters(text, t.text);
    return Array.from({ length: t.text.length }, (_, i) =>
      map[i] >= 0 ? chars[map[i]] : null,
    );
  }

  // Editor content, lines and look of a piece of text
  read(texts: AstText[], isHeading: boolean) {
    const inline: JSONContent[] = [];
    const lines: PdfLine[] = [];
    const spans: Array<TextLook & { length: number }> = [];
    let text = "";
    const append = (
      value: string,
      marks: Array<{ type: string; attrs?: Record<string, unknown> }>,
      look: TextLook,
    ) => {
      const last = inline.at(-1);
      if (last && JSON.stringify(last.marks ?? []) === JSON.stringify(marks)) {
        last.text += value;
      } else {
        inline.push({
          type: "text",
          text: value,
          ...(marks.length ? { marks } : {}),
        });
      }
      spans.push({ ...look, length: value.length });
      text += value;
    };
    for (const t of texts) {
      const b = t.bounds;
      const base = b.baseline ?? b.y + b.height;
      const last = lines.at(-1);
      const sameLine =
        last &&
        Math.abs(last.baseline - base) < Math.max(2, 0.45 * (t.size ?? 10));
      if (sameLine) {
        last.top = Math.min(last.top, b.y);
        last.bottom = Math.max(last.bottom, b.y + b.height);
        last.x0 = Math.min(last.x0, b.x);
        last.x1 = Math.max(last.x1, b.x + b.width);
        if (!t.sub && !t.sup) last.baseline = base;
      } else {
        // Lines join with a space unless the word was cut in two
        if (text && !/[\s-]$/.test(text) && !/^\s/.test(t.text)) {
          append(" ", inline.at(-1)?.marks ?? [], spans.at(-1) ?? {});
        }
        lines.push({
          baseline: base,
          top: b.y,
          bottom: b.y + b.height,
          x0: b.x,
          x1: b.x + b.width,
        });
      }
      const drawn = this.under(t);
      for (let i = 0; i < t.text.length;) {
        const first = drawn[i];
        let end = i + 1;
        while (
          end < t.text.length &&
          (!t.text[end].trim() ||
            (drawn[end]?.color === first?.color &&
              drawn[end]?.underline === first?.underline &&
              drawn[end]?.strike === first?.strike))
        ) {
          end += 1;
        }
        const marks: Array<{ type: string; attrs?: Record<string, unknown> }> =
          [];
        if (t.link) marks.push({ type: "link", attrs: { href: t.link } });
        if (t.bold && !isHeading) marks.push({ type: "bold" });
        if (t.italic) marks.push({ type: "italic" });
        if (first?.underline && !t.link) marks.push({ type: "underline" });
        if (first?.strike) marks.push({ type: "strike" });
        if (t.sub) marks.push({ type: "subscript" });
        if (t.sup) marks.push({ type: "superscript" });
        append(t.text.slice(i, end), marks, {
          font: t.font,
          size: t.sub || t.sup ? undefined : t.size,
          color: first?.color || undefined,
        });
        i = end;
      }
    }
    const main: TextLook = {};
    for (const key of ["font", "size", "color"] as const) {
      const counts = new Map<string | number, number>();
      for (const s of spans) {
        const v = s[key];
        if (v !== undefined) counts.set(v, (counts.get(v) ?? 0) + s.length);
      }
      const best = [...counts].sort((x, y) => y[1] - x[1])[0]?.[0];
      if (best !== undefined) Object.assign(main, { [key]: best });
    }
    const runs: RunLook[] = [];
    let at = 0;
    for (const { length, ...s } of spans) {
      const diff: TextLook = {};
      if (s.font && s.font !== main.font) diff.font = s.font;
      if (s.size && s.size !== main.size) diff.size = s.size;
      if (s.color && s.color !== main.color) diff.color = s.color;
      if (Object.keys(diff).length)
        runs.push({ from: at, to: at + length, ...diff });
      at += length;
    }
    const pitches = lines
      .slice(1)
      .map((l, i) => l.baseline - lines[i].baseline);
    const look: UnitLook = {
      ...main,
      bold: texts.every((t) => t.bold) || undefined,
      italic: texts.every((t) => t.italic) || undefined,
      linePoints: pitches.length ? round(median(pitches)) : undefined,
      runs: runs.length ? runs : undefined,
    };
    return { inline, lines, look, text };
  }

  // Number or bullet standing left of a list item's first line
  marker(line: PdfLine): PdfText | null {
    const hits = this.texts.filter(
      (t) =>
        t.text.trim() &&
        Math.abs(t.baseline - line.baseline) < 2 &&
        t.x < line.x0 - 1 &&
        t.x > line.x0 - 70 &&
        t.text.trim().length <= 6,
    );
    const hit = hits.sort((a, b) => b.x - a.x)[0] ?? null;
    if (hit) this.claimed.add(hit);
    return hit;
  }

  // Where the text holding a line begins, marker included
  startOf(line: PdfLine): number {
    const hit = this.texts.find(
      (t) =>
        Math.abs(t.baseline - line.baseline) < 1 &&
        t.x < line.x0 &&
        t.x + t.width > line.x0 + 1,
    );
    return hit?.x ?? line.x0;
  }

  unclaimed(): PdfText[] {
    return this.texts.filter((t) => t.text.trim() && !this.claimed.has(t));
  }

  // Drawings officeparser has no node for: charts, diagrams and logos made of lines
  figures(taken: PdfBox[]): PdfBox[] {
    const { data, width, height } = this.raster;
    const cell = 4 * SCALE;
    const cols = Math.ceil(width / cell);
    const rows = Math.ceil(height / cell);
    const ink = new Uint8Array(cols * rows);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        if (data[i] + data[i + 1] + data[i + 2] < 690) {
          ink[Math.floor(y / cell) * cols + Math.floor(x / cell)] = 1;
        }
      }
    }
    const clear = (b: PdfBox, pad: number) => {
      const c0 = Math.max(0, Math.floor(((b.x0 - pad) * SCALE) / cell));
      const c1 = Math.min(cols - 1, Math.floor(((b.x1 + pad) * SCALE) / cell));
      const r0 = Math.max(0, Math.floor(((b.y0 - pad) * SCALE) / cell));
      const r1 = Math.min(rows - 1, Math.floor(((b.y1 + pad) * SCALE) / cell));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) ink[r * cols + c] = 0;
      }
    };
    taken.forEach((b) => clear(b, 1));
    for (const t of this.unclaimed()) {
      clear(
        {
          x0: t.x,
          x1: t.x + t.width,
          y0: t.baseline - t.size,
          y1: t.baseline + t.size * 0.3,
        },
        1,
      );
    }
    const seen = new Uint8Array(ink.length);
    const out: PdfBox[] = [];
    for (let start = 0; start < ink.length; start++) {
      if (!ink[start] || seen[start]) continue;
      const stack = [start];
      seen[start] = 1;
      let [r0, r1, c0, c1, count] = [rows, 0, cols, 0, 0];
      while (stack.length) {
        const at = stack.pop()!;
        const r = Math.floor(at / cols);
        const c = at % cols;
        count += 1;
        r0 = Math.min(r0, r);
        r1 = Math.max(r1, r);
        c0 = Math.min(c0, c);
        c1 = Math.max(c1, c);
        // Parts of one drawing may stand a little apart
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
            const n = nr * cols + nc;
            if (ink[n] && !seen[n]) {
              seen[n] = 1;
              stack.push(n);
            }
          }
        }
      }
      const w = (c1 - c0 + 1) * 4;
      const h = (r1 - r0 + 1) * 4;
      const full = count / ((r1 - r0 + 1) * (c1 - c0 + 1));
      const page = (width / SCALE) * (height / SCALE);
      if (w < 28 || h < 28 || full < 0.15 || w * h > page * 0.7) continue;
      out.push({ x0: c0 * 4, y0: r0 * 4, x1: (c1 + 1) * 4, y1: (r1 + 1) * 4 });
    }
    return out;
  }

  // Lines of a table: where its rows and columns are drawn, and their colour
  grid(box: PdfBox): { xs: number[]; ys: number[]; color: string | null } {
    const { data, width, height } = this.raster;
    const pad = 14;
    const px = (v: number, max: number) =>
      Math.min(max - 1, Math.max(0, Math.round(v * SCALE)));
    const x0 = px(box.x0 - pad, width);
    const x1 = px(box.x1 + pad, width);
    const y0 = px(box.y0 - pad, height);
    const y1 = px(box.y1 + pad, height);
    const inner = {
      x0: px(box.x0, width),
      x1: px(box.x1, width),
      y0: px(box.y0, height),
      y1: px(box.y1, height),
    };
    let color: string | null = null;
    // A line is darker than the pixels on both sides of it, all along
    const scan = (
      from: number,
      to: number,
      a: number,
      b: number,
      vertical: boolean,
    ) => {
      const at = (p: number, q: number) => {
        const i = vertical ? (q * width + p) * 4 : (p * width + q) * 4;
        return data[i] + data[i + 1] + data[i + 2];
      };
      const found: number[] = [];
      for (
        let p = Math.max(3, from);
        p <= Math.min(to, (vertical ? width : height) - 4);
        p++
      ) {
        let hits = 0;
        let total = 0;
        for (let q = a; q <= b; q += 2) {
          total += 1;
          const v = at(p, q);
          if (v < at(p - 3, q) - 45 && v < at(p + 3, q) - 45) hits += 1;
        }
        if (hits < total * 0.7) continue;
        if (found.length && p - found.at(-1)! <= 3) continue;
        found.push(p);
        if (!color) {
          const q = Math.round((a + b) / 2);
          const i = vertical ? (q * width + p) * 4 : (p * width + q) * 4;
          color = `#${[0, 1, 2].map((k) => data[i + k].toString(16).padStart(2, "0")).join("")}`;
        }
      }
      return found.map((p) => p / SCALE);
    };
    const ys = scan(y0, y1, inner.x0, inner.x1, false);
    // Row lines reach past the text to the table's real edges
    let left = x0;
    let right = x1;
    if (ys.length) {
      const y = Math.round(ys[0] * SCALE);
      const dark = (x: number) => {
        const at = (row: number) => {
          const i = (row * width + x) * 4;
          return data[i] + data[i + 1] + data[i + 2];
        };
        return at(y) < Math.max(at(y - 3), at(y + 3)) - 45;
      };
      left = inner.x0;
      right = inner.x1;
      while (left > 1 && dark(left - 1)) left -= 1;
      while (right < width - 2 && dark(right + 1)) right += 1;
      left -= 3;
      right += 3;
    }
    const xs = scan(
      Math.max(0, left),
      Math.min(width - 1, right),
      inner.y0,
      inner.y1,
      true,
    );
    return { xs, ys, color };
  }
}

// ---------- Reading order ----------

// Splits a page into bands of side-by-side columns, the way the text runs
function readingOrder(pieces: Piece[]): Array<{ columns: Piece[][] }> {
  type Band = { y0: number; y1: number; columns: Piece[][] };
  const sorted = [...pieces].sort((a, b) => a.box.y0 - b.box.y0);
  const rough: Array<{ y0: number; y1: number; items: Piece[] }> = [];
  for (const p of sorted) {
    const last = rough.at(-1);
    if (last && p.box.y0 < last.y1 - 1.5) {
      last.items.push(p);
      last.y1 = Math.max(last.y1, p.box.y1);
    } else rough.push({ y0: p.box.y0, y1: p.box.y1, items: [p] });
  }
  const split = (items: Piece[]): Piece[][] => {
    const cols: Array<{ x0: number; x1: number; items: Piece[] }> = [];
    for (const p of [...items].sort((a, b) => a.box.x0 - b.box.x0)) {
      const hits = cols.filter(
        (c) => p.box.x0 < c.x1 - 1 && p.box.x1 > c.x0 + 1,
      );
      if (!hits.length) {
        cols.push({ x0: p.box.x0, x1: p.box.x1, items: [p] });
        continue;
      }
      const [first, ...rest] = hits;
      for (const c of rest) {
        first.items.push(...c.items);
        first.x0 = Math.min(first.x0, c.x0);
        first.x1 = Math.max(first.x1, c.x1);
        cols.splice(cols.indexOf(c), 1);
      }
      first.items.push(p);
      first.x0 = Math.min(first.x0, p.box.x0);
      first.x1 = Math.max(first.x1, p.box.x1);
    }
    return cols
      .sort((a, b) => a.x0 - b.x0)
      .map((c) => c.items.sort((a, b) => a.box.y0 - b.box.y0));
  };
  const bands: Band[] = rough.map((b) => ({
    y0: b.y0,
    y1: b.y1,
    columns: split(b.items),
  }));
  // Gaps at the same height in both columns cut a column in two; join those parts again
  const span = (c: Piece[]) => union(c.map((p) => p.box));
  const out: Band[] = [];
  for (const band of bands) {
    const prev = out.at(-1);
    if (prev && prev.columns.length > 1) {
      const slots = prev.columns.map(span);
      const place = band.columns.map((c) => {
        const s = span(c);
        const i = slots.findIndex((x, k) => {
          const left = k ? slots[k - 1].x1 : -Infinity;
          const right = k < slots.length - 1 ? slots[k + 1].x0 : Infinity;
          return (
            s.x0 > left - 1 && s.x1 < right + 1 && s.x0 < x.x1 && s.x1 > x.x0
          );
        });
        return i;
      });
      const last = prev.columns.length - 1;
      // Reading the first column on past this gap is what makes it a column
      const flowsDown = place.some(
        (i, k) =>
          i >= 0 &&
          i < last &&
          band.columns[k][0].order < prev.columns[last][0].order,
      );
      const onlyLast =
        place.length === 1 &&
        place[0] === last &&
        prev.columns.every(
          (c) => c.reduce((n, p) => n + p.lines.length, 0) > 3,
        );
      if (place.every((i) => i >= 0) && (flowsDown || onlyLast)) {
        place.forEach((i, k) => prev.columns[i].push(...band.columns[k]));
        prev.y1 = Math.max(prev.y1, band.y1);
        continue;
      }
    }
    out.push(band);
  }
  return out;
}

// ---------- Whole file ----------

function alignmentOf(
  lines: PdfLine[],
  column: { x0: number; x1: number },
): {
  align: UnitLook["align"];
  left: number;
  right: number;
  firstLine: number;
} {
  const near = (a: number, b: number, by = 1.6) => Math.abs(a - b) <= by;
  const x0 = Math.min(...lines.map((l) => l.x0));
  const x1 = Math.max(...lines.map((l) => l.x1));
  const width = column.x1 - column.x0;
  const centre = (l: PdfLine) => (l.x0 + l.x1) / 2;
  const middle = (column.x0 + column.x1) / 2;
  if (lines.length === 1) {
    const l = lines[0];
    if (near(centre(l), middle, 3) && l.x0 - column.x0 > 14) {
      return { align: "center", left: 0, right: 0, firstLine: 0 };
    }
    if (near(l.x1, column.x1) && l.x0 - column.x0 > width * 0.35) {
      return { align: "right", left: 0, right: 0, firstLine: 0 };
    }
    return { align: "left", left: l.x0 - column.x0, right: 0, firstLine: 0 };
  }
  const rest = lines.slice(1);
  const body = Math.min(...rest.map((l) => l.x0));
  const sameLeft = rest.every((l) => near(l.x0, body));
  if (!sameLeft || (rest.length === 1 && !near(lines[0].x0, body, 60))) {
    if (lines.every((l) => near(centre(l), centre(lines[0]), 2.5))) {
      return {
        align: "center",
        left: 0,
        right: 0,
        firstLine: 0,
      };
    }
    if (lines.every((l) => near(l.x1, x1))) {
      return { align: "right", left: 0, right: 0, firstLine: 0 };
    }
  }
  if (
    !near(lines[0].x0, body) &&
    lines.every((l) => near(centre(l), centre(lines[0]), 1.2)) &&
    near(centre(lines[0]), middle, 4)
  ) {
    return { align: "center", left: 0, right: 0, firstLine: 0 };
  }
  const full = lines.slice(0, -1);
  const justified =
    full.every((l) => near(l.x1, x1, 1.2)) &&
    (full.length > 1 || near(x1, column.x1, 1.2));
  // Only justified text says where its right edge is
  const right = justified && column.x1 - x1 > 6 ? column.x1 - x1 : 0;
  return {
    align: justified ? "justify" : "left",
    left: Math.min(body, sameLeft ? body : x0) - column.x0,
    right,
    firstLine: near(lines[0].x0, body) ? 0 : lines[0].x0 - body,
  };
}

const trimLook = (look: UnitLook): UnitLook =>
  Object.fromEntries(
    Object.entries(look)
      .filter(([, v]) => v !== undefined && v !== 0)
      .map(([k, v]) => [k, typeof v === "number" ? round(v) : v]),
  );

const romanValue = (s: string) => {
  const v: Record<string, number> = {
    i: 1,
    v: 5,
    x: 10,
    l: 50,
    c: 100,
    d: 500,
    m: 1000,
  };
  return [...s].reduce(
    (sum, c, i) => sum + (v[c] < (v[s[i + 1]] ?? 0) ? -v[c] : v[c]),
    0,
  );
};

// Number an item's marker stands for: "3." and "c)" are both 3
function markerNumber(marker: string): number | null {
  const core = marker
    .toLowerCase()
    .replace(/[^a-z0-9.]/g, "")
    .replace(/\.$/, "");
  const last = core.split(".").at(-1) ?? "";
  if (/^\d{1,4}$/.test(last)) return Number(last);
  if (/^[ivxl]{2,}$/.test(last)) return romanValue(last);
  if (/^[a-z]$/.test(last)) return last.charCodeAt(0) - 96;
  return null;
}

function markerStyle(marker: string): string | undefined {
  const core = marker.replace(/[^A-Za-z0-9]/g, "");
  if (/^[ivx]{2,}$/.test(core) || core === "i") return "i";
  if (/^[IVX]{2,}$/.test(core) || core === "I") return "I";
  if (/^[a-z]$/.test(core)) return "a";
  return /^[A-Z]$/.test(core) ? "A" : undefined;
}

export async function readPdfSource(
  bytes: Uint8Array,
  imageAddress: (key: string) => string | null,
): Promise<PdfSource> {
  const [ast, pdf] = await Promise.all([
    OfficeParser.parseOffice(Buffer.from(bytes), {
      fileType: "pdf",
      extractAttachments: true,
      includeBreakNodes: true,
    }),
    openPdf(bytes),
  ]);
  try {
    return await readPages(ast, pdf, imageAddress);
  } finally {
    await pdf.close();
  }
}

async function readPages(
  ast: Awaited<ReturnType<typeof OfficeParser.parseOffice>>,
  pdf: OpenPdf,
  imageAddress: (key: string) => string | null,
): Promise<PdfSource> {
  const attachments = new Map(ast.attachments.map((a) => [a.name, a]));
  const pictures = new Map<string, Buffer>();
  const pages: Array<{
    width: number;
    height: number;
    bands: Array<{ columns: Piece[][] }>;
    reader: PageReader;
  }> = [];

  const pageNodes = ast.content.filter((n) => n.type === "page");
  let order = 0;
  for (const [index, pageNode] of pageNodes.entries()) {
    const meta = pageNode.metadata as {
      pageNumber: number;
      pageWidth: number;
      pageHeight: number;
    };
    const number = meta.pageNumber ?? index + 1;
    const [texts, raster] = await Promise.all([
      pdf.text(number),
      pdf.raster(number, SCALE),
    ]);
    const reader = new PageReader(texts, raster);
    const pieces: Piece[] = [];
    const listSizes = new Map<string, number>();
    for (const n of pageNode.children ?? []) {
      const id = (n.metadata as { listId?: string } | undefined)?.listId;
      if (n.type === "list" && id)
        listSizes.set(id, (listSizes.get(id) ?? 0) + 1);
    }

    for (const n of pageNode.children ?? []) {
      order += 1;
      const bounds = boundsOf(n);
      if (n.type === "image") {
        if (!bounds) continue;
        const name = (n.metadata as { attachmentName?: string }).attachmentName;
        const box = toBox(bounds);
        const key = `p${number}-${pieces.length}-${name ?? "picture"}`;
        const file = name ? attachments.get(name) : undefined;
        const usable =
          file && /^image\/(png|jpeg|gif)$/.test(file.mimeType ?? "");
        pictures.set(
          key,
          usable
            ? Buffer.from(file.data, "base64")
            : await pdf.png(number, 3, box),
        );
        pieces.push(picture(key, box, order, imageAddress));
        continue;
      }
      if (n.type === "table") {
        const piece = readTable(n, reader, order);
        if (piece) pieces.push(piece);
        continue;
      }
      const texts_ = textsOf(n);
      if (!texts_.some((t) => t.text.trim())) continue;
      const isHeading = n.type === "heading";
      const { inline, lines, look, text } = reader.read(texts_, isHeading);
      const box = union(lines.map((l) => ({ ...l, y0: l.top, y1: l.bottom })));
      const piece: Piece = { box, lines, node: {}, look, text, order };
      if (isHeading) {
        const level = Math.min(
          3,
          Math.max(1, Number((n.metadata as { level?: number })?.level) || 1),
        );
        piece.node = { type: "heading", attrs: { level }, content: inline };
      } else {
        piece.node = { type: "paragraph", content: inline };
      }
      if (n.type === "list") {
        const m = n.metadata as {
          listType?: string;
          indentation?: number;
          itemIndex?: number;
          marker?: string;
          listId?: string;
        };
        const drawn = reader.marker(lines[0]);
        const marker = (drawn?.text ?? m.marker ?? "").trim();
        const start = drawn?.x ?? reader.startOf(lines[0]);
        const ordered = m.listType === "ordered";
        // "A. Rahman" alone is a name, not a list
        if (
          ordered &&
          (listSizes.get(m.listId ?? "") ?? 1) < 2 &&
          /^[A-Za-z]\W*$/.test(marker)
        ) {
          const lead = `${marker} `;
          inline.unshift({ type: "text", text: lead });
          piece.text = lead + text;
          piece.look.runs = look.runs?.map((r) => ({
            ...r,
            from: r.from + lead.length,
            to: r.to + lead.length,
          }));
          lines[0].x0 = start;
          piece.box.x0 = Math.min(piece.box.x0, start);
        } else {
          piece.list = {
            level: Math.min(5, m.indentation ?? 0),
            ordered,
            position:
              (ordered ? markerNumber(marker) : null) ?? (m.itemIndex ?? 0) + 1,
            style: ordered ? markerStyle(marker) : undefined,
          };
          look.label = ordered && marker ? marker : "\u2022";
          look.firstLine = start < lines[0].x0 ? start - lines[0].x0 : -18;
        }
      }
      pieces.push(piece);
    }

    const tables = pieces.filter((p) => p.node.type === "table");
    const drawings = reader.figures(
      pieces.map((p) =>
        tables.includes(p)
          ? {
              x0: p.box.x0 - 8,
              x1: p.box.x1 + 8,
              y0: p.box.y0 - 8,
              y1: p.box.y1 + 8,
            }
          : p.box,
      ),
    );
    for (const box of drawings) {
      const inside = pieces.filter((p) => {
        const x = (p.box.x0 + p.box.x1) / 2;
        const y = (p.box.y0 + p.box.y1) / 2;
        return x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1;
      });
      // A frame around running text is decoration, not a figure
      if (
        inside.some((p) => p.lines.length > 2 || p.node.type !== "paragraph")
      ) {
        continue;
      }
      const full = union([box, ...inside.map((p) => p.box)]);
      const key = `p${number}-figure-${Math.round(full.x0)}-${Math.round(full.y0)}`;
      pictures.set(key, await pdf.png(number, 3, full));
      const at = inside[0]?.order ?? nearestOrder(pieces, full);
      for (const p of inside) pieces.splice(pieces.indexOf(p), 1);
      pieces.push(picture(key, full, at, imageAddress));
    }
    pages.push({
      width: meta.pageWidth,
      height: meta.pageHeight,
      bands: readingOrder(pieces),
      reader,
    });
  }

  const running = takeRunning(pages);
  const area = textArea(pages);
  const out = assemble(pages, area, pictures, ast);
  const merge = (a: RunningLine[], b: RunningLine[]) =>
    [
      ...a,
      ...b.filter((l) => !a.some((x) => Math.abs(x.baseline - l.baseline) < 3)),
    ].sort((x, y) => x.baseline - y.baseline);
  return {
    ...out,
    headers: merge(running.headers, out.headers),
    footers: merge(running.footers, out.footers),
  };
}

// Takes out single lines that stand at the same place on every page: running heads and feet
function takeRunning(
  pages: Array<{ bands: Array<{ columns: Piece[][] }>; height: number }>,
): { headers: RunningLine[]; footers: RunningLine[] } {
  const found = { headers: [] as RunningLine[], footers: [] as RunningLine[] };
  if (pages.length < 2) return found;
  const flat = (p: (typeof pages)[number]) =>
    p.bands.flatMap((b) => b.columns.flat());
  const plain = (p: Piece) => p.text.replace(/\d+/g, "#").trim();
  for (const side of ["headers", "footers"] as const) {
    for (let depth = 0; depth < 3; depth++) {
      const edge = pages.map((p) => {
        const all = flat(p).sort((a, b) => a.box.y0 - b.box.y0);
        return side === "headers" ? all[0] : all.at(-1);
      });
      const first = edge[0];
      if (!first || first.lines.length !== 1) break;
      const near =
        side === "headers"
          ? first.box.y1 < pages[0].height * 0.15
          : first.box.y0 > pages[0].height * 0.85;
      const same = edge.every(
        (p) =>
          p &&
          p.lines.length === 1 &&
          plain(p) === plain(first) &&
          Math.abs(p.lines[0].baseline - first.lines[0].baseline) < 2,
      );
      if (!near || !same) break;
      const [line] = first.lines;
      found[side].push({
        baseline: line.baseline,
        top: line.top,
        bottom: line.bottom,
        parts: [
          {
            text: first.text,
            x: line.x0,
            x1: line.x1,
            font: first.look.font,
            size: first.look.size,
            bold: first.look.bold,
            italic: first.look.italic,
            color: first.look.color,
            pageNumber:
              /(^|\D)1(\D|$)/.test(first.text) && edge[1]?.text !== first.text,
          },
        ],
      });
      pages.forEach((p, i) => {
        for (const band of p.bands) {
          band.columns = band.columns
            .map((c) => c.filter((x) => x !== edge[i]))
            .filter((c) => c.length);
        }
        p.bands = p.bands.filter((b) => b.columns.length);
      });
    }
  }
  return found;
}

function nearestOrder(pieces: Piece[], box: PdfBox): number {
  const above = pieces
    .filter(
      (p) => p.box.y1 <= box.y0 + 2 && p.box.x0 < box.x1 && p.box.x1 > box.x0,
    )
    .sort((a, b) => b.box.y1 - a.box.y1)[0];
  return (above?.order ?? 0) + 0.5;
}

function picture(
  key: string,
  box: PdfBox,
  order: number,
  imageAddress: (key: string) => string | null,
): Piece {
  return {
    box,
    lines: [],
    order,
    text: "",
    look: {},
    node: {
      type: "image",
      attrs: {
        src: imageAddress(key) ?? key,
        alt: null,
        title: null,
        width: Math.max(8, Math.round(((box.x1 - box.x0) * 96) / 72)),
        align: "center",
      },
    },
  };
}

function readTable(
  n: OfficeContentNode,
  reader: PageReader,
  order: number,
): Piece | null {
  const bounds = boundsOf(n);
  if (!bounds) return null;
  const box = toBox(bounds);
  const { xs, ys, color } = reader.grid(box);
  const cells: CellLook[][] = [];
  const lines: PdfLine[] = [];
  const places: PdfCell[][] = [];
  let firstBold = true;
  let cols = 0;
  const rows = (n.children ?? []).map((row, r) => {
    const looks: CellLook[] = [];
    const spots: PdfCell[] = [];
    places.push(spots);
    const content = (row.children ?? []).map((cell) => {
      const spot: PdfCell = { x0: 0, x1: 0, lines: [] };
      spots.push(spot);
      const m = cell.metadata as {
        colSpan?: number;
        rowSpan?: number;
        backgroundColor?: string;
      };
      const parts = (cell.children?.length ? cell.children : [cell])
        .map(textsOf)
        .filter((t) => t.length);
      let look: CellLook = {};
      const paragraphs = parts.map((texts, i) => {
        const read = reader.read(texts, false);
        lines.push(...read.lines);
        spot.lines.push(...read.lines);
        if (i === 0) {
          look = {
            font: read.look.font,
            size: read.look.size,
            color: read.look.color,
          };
        }
        if (r === 0 && !texts.every((t) => t.bold)) firstBold = false;
        return { type: "paragraph", content: read.inline } as JSONContent;
      });
      look.fill = m?.backgroundColor;
      looks.push(trimLook(look));
      return {
        type: "tableCell",
        attrs: {
          colspan: m?.colSpan ?? 1,
          rowspan: m?.rowSpan ?? 1,
          colwidth: null as number[] | null,
        },
        content: paragraphs.length ? paragraphs : [{ type: "paragraph" }],
      } as JSONContent;
    });
    cells.push(looks);
    cols = Math.max(
      cols,
      content.reduce((sum, c) => sum + Number(c.attrs?.colspan ?? 1), 0),
    );
    return { type: "tableRow", content };
  });
  if (!rows.length || !cols) return null;

  // Column edges: the drawn lines, or the middle between neighbouring texts
  let edges = xs.length === cols + 1 ? xs : null;
  if (!edges) {
    const starts: number[] = [];
    (n.children ?? []).forEach((row) => {
      let c = 0;
      for (const cell of row.children ?? []) {
        const b = boundsOf(cell);
        if (b && cell.text?.trim())
          starts[c] = Math.min(starts[c] ?? Infinity, b.x);
        c += (cell.metadata as { colSpan?: number })?.colSpan ?? 1;
      }
    });
    edges = Array.from({ length: cols + 1 }, (_, c) =>
      c === cols
        ? Math.max(box.x1 + 5, xs.at(-1) ?? 0)
        : (starts[c] ?? box.x0 + ((box.x1 - box.x0) * c) / cols) - 5.4,
    );
  }
  const widths = edges
    .slice(1)
    .map((x, i) => Math.max(8, Math.round(((x - edges[i]) * 96) / 72)));
  rows.forEach((row, r) => {
    let c = 0;
    row.content.forEach((cell, k) => {
      const span = Number(cell.attrs?.colspan ?? 1);
      cell.attrs = { ...cell.attrs, colwidth: widths.slice(c, c + span) };
      places[r][k].x0 = edges[c] ?? box.x0;
      places[r][k].x1 = edges[c + span] ?? box.x1;
      c += span;
    });
  });
  const text = rows[0].content.some((c) =>
    c.content?.some((p) => p.content?.length),
  );
  if (firstBold && text && rows.length > 1) {
    for (const cell of rows[0].content) {
      cell.type = "tableHeader";
      for (const p of cell.content ?? []) {
        for (const t of p.content ?? []) {
          t.marks = t.marks?.filter((m) => m.type !== "bold");
        }
      }
    }
  }
  const drawn: PdfBox = {
    x0: Math.min(box.x0, edges[0]),
    x1: Math.max(box.x1, edges.at(-1)!),
    y0: Math.min(box.y0, ys[0] ?? box.y0),
    y1: Math.max(box.y1, ys.at(-1) ?? box.y1),
  };
  return {
    box: drawn,
    lines,
    cells: places,
    order,
    text: "",
    look: {
      cells,
      border: xs.length || ys.length ? (color ?? "#000000") : "none",
    },
    node: { type: "table", content: rows },
  };
}

// The part of the page body text fills, judged from paragraphs that run over several lines
function textArea(
  pages: Array<{
    width: number;
    height: number;
    bands: Array<{ columns: Piece[][] }>;
  }>,
): PdfBox {
  const all = pages.flatMap((p) => p.bands.flatMap((b) => b.columns.flat()));
  const wide = all.filter(
    (p) => p.lines.length > 1 && p.node.type !== "table" && !p.list,
  );
  const boxes = (wide.length ? wide : all).map((p) => p.box);
  const page = pages[0] ?? { width: 595, height: 842 };
  if (!boxes.length) {
    return { x0: 72, y0: 72, x1: page.width - 72, y1: page.height - 72 };
  }
  const outer = union(boxes);
  const everything = union(all.map((p) => p.box));
  return {
    x0: Math.max(0, outer.x0),
    x1: Math.min(page.width, outer.x1),
    y0: everything.y0,
    y1: everything.y1,
  };
}

function assemble(
  read: Array<{
    width: number;
    height: number;
    bands: Array<{ columns: Piece[][] }>;
  }>,
  area: PdfBox,
  pictures: Map<string, Buffer>,
  ast: Awaited<ReturnType<typeof OfficeParser.parseOffice>>,
): PdfSource {
  const content: JSONContent[] = [];
  const pieceOf = new Map<JSONContent, { piece: Piece; page: number }>();
  let items: ListItem[] = [];
  // Where the text of each open list level starts
  let depths: number[] = [];
  const flush = () => {
    content.push(...buildLists(items));
    items = [];
    depths = [];
  };
  const bodyPitch = median(
    read
      .flatMap((p) => p.bands.flatMap((b) => b.columns.flat()))
      .filter((p) => p.look.linePoints && p.look.size)
      .map((p) => p.look.linePoints! / p.look.size!),
  );

  read.forEach((page, pageIndex) => {
    let firstOnPage = true;
    let above: Piece | null = null;
    for (const band of page.bands) {
      const single = band.columns.length === 1;
      band.columns.forEach((column) => {
        const own = union(column.map((p) => p.box));
        const x0 = single ? Math.min(area.x0, own.x0) : own.x0;
        const x1 = single ? Math.max(area.x1, own.x1) : own.x1;
        let prev: Piece | null = above;
        for (const piece of column) {
          const { look, lines, node, box } = piece;
          if (node.type === "image") {
            const middle = (box.x0 + box.x1) / 2;
            const offset = middle - (x0 + x1) / 2;
            const align =
              Math.abs(offset) < 8
                ? "center"
                : box.x0 - x0 < 8
                  ? "left"
                  : x1 - box.x1 < 8
                    ? "right"
                    : "left";
            node.attrs = { ...node.attrs, align };
            look.align = align;
            look.left = align === "left" ? box.x0 - x0 : undefined;
          } else if (node.type !== "table") {
            const a = alignmentOf(lines, { x0, x1 });
            look.linePoints ??= round((bodyPitch || 1.2) * (look.size ?? 11));
            const marker = piece.list ? look.firstLine : undefined;
            Object.assign(look, a);
            if (piece.list) {
              look.align = a.align === "justify" ? "justify" : "left";
              look.left = lines[0].x0 - x0;
              look.firstLine = marker;
            } else if (a.align && a.align !== "left") {
              node.attrs = { ...node.attrs, textAlign: a.align };
            }
          } else {
            look.left = box.x0 - x0;
          }
          if (prev) {
            const top = lines[0]
              ? lines[0].baseline - (look.linePoints ?? 0)
              : box.y0;
            const end =
              prev.lines.length && prev.node.type !== "table"
                ? prev.lines.at(-1)!.baseline
                : prev.box.y1;
            look.before = Math.max(0, top - end);
          }
          if (firstOnPage && pageIndex > 0) look.pageBreak = true;
          firstOnPage = false;
          piece.look = trimLook(look);
          pieceOf.set(node, { piece, page: pageIndex + 1 });
          if (piece.list) {
            delete node.attrs;
            const start = lines[0].x0 - x0;
            while (depths.length && depths.at(-1)! > start + 4) depths.pop();
            if (!depths.length || depths.at(-1)! < start - 8)
              depths.push(start);
            piece.list.level = depths.length - 1;
            items.push({ info: piece.list, content: node });
          } else {
            flush();
            content.push(node);
          }
          prev = piece;
        }
      });
      above = band.columns
        .flat()
        .reduce((low, p) => (p.box.y1 > low.box.y1 ? p : low));
    }
  });
  flush();

  const { markdown, units, origins } = toMarkdownUnits(content);
  const looks: UnitLook[] = [];
  const regions: PdfSource["regions"] = [];
  const unitOf = new Map<Piece, number>();
  units.forEach((unit, i) => {
    const from = origins[i] ? pieceOf.get(origins[i]!) : undefined;
    if (!from) {
      looks.push({});
      regions.push(null);
      return;
    }
    const { piece, page } = from;
    unitOf.set(piece, i);
    const runs = alignRuns(piece.look.runs, piece.text, unit.text);
    looks.push(
      runs ? { ...piece.look, runs } : { ...piece.look, runs: undefined },
    );
    regions.push({
      ...piece.box,
      page,
      lines: piece.lines,
      cells: piece.cells,
    });
  });

  const pages: PdfPage[] = read.map((page) => ({
    width: page.width,
    height: page.height,
    bands: page.bands.map((band) => {
      const all = union(band.columns.flat().map((p) => p.box));
      return {
        top: all.y0,
        bottom: all.y1,
        columns: band.columns.map((column) => {
          const box = union(column.map((p) => p.box));
          return {
            x0: box.x0,
            x1: box.x1,
            units: column
              .map((p) => unitOf.get(p))
              .filter((i): i is number => i !== undefined),
          };
        }),
      };
    }),
  }));
  const aux = ast.auxiliary as
    | { headers?: OfficeContentNode[]; footers?: OfficeContentNode[] }
    | undefined;
  return {
    pages,
    units,
    regions,
    looks,
    markdown,
    pictures,
    area,
    headers: runningLines(aux?.headers),
    footers: runningLines(aux?.footers),
  };
}

// Lines of the first page that has them; the others only differ in their page number
function runningLines(nodes: OfficeContentNode[] | undefined): RunningLine[] {
  const lines: RunningLine[] = [];
  const seen = new Set<string>();
  for (const node of nodes ?? []) {
    const page = Number((node.metadata as { page?: number })?.page) || 1;
    for (const t of textsOf(node)) {
      const key = `${Math.round(t.bounds.x / 12)}:${Math.round(t.bounds.y)}`;
      const plain = t.text.replace(/\d+/g, "#");
      if (seen.has(key) || seen.has(plain)) continue;
      seen.add(key);
      seen.add(plain);
      const base = t.bounds.baseline ?? t.bounds.y + t.bounds.height;
      let line = lines.find((l) => Math.abs(l.baseline - base) < 2);
      if (!line) {
        line = {
          baseline: base,
          top: t.bounds.y,
          bottom: t.bounds.y + t.bounds.height,
          parts: [],
        };
        lines.push(line);
      }
      const field = new RegExp(`(^|\\D)${page}(\\D|$)`).test(t.text);
      line.parts.push({
        text: t.text,
        x: t.bounds.x,
        x1: t.bounds.x + t.bounds.width,
        font: t.font,
        size: t.size,
        bold: t.bold || undefined,
        italic: t.italic || undefined,
        pageNumber: field,
      });
      line.parts.sort((a, b) => a.x - b.x);
    }
  }
  return lines.sort((a, b) => a.baseline - b.baseline);
}

// Left, middle and right part of the header or footer, with tabs between them
function runningText(lines: RunningLine[], width: number): string | undefined {
  const columns = ["", "", ""];
  for (const { text, x, x1 } of lines.flatMap((l) => l.parts)) {
    const middle = (x + x1) / 2 / width;
    const column = Math.abs(middle - 0.5) < 0.06 ? 1 : middle < 0.5 ? 0 : 2;
    columns[column] = [columns[column], text.trim()]
      .filter(Boolean)
      .join(" \u00b7 ");
  }
  const line = columns.map((c) => c.slice(0, 150)).join("\t");
  return line.trim() ? line : undefined;
}

export function pdfLayout(
  source: PdfSource,
  images: Record<string, string>,
): DocumentLayout {
  const { pages, area, units, looks } = source;
  const page = pages[0] ?? { width: 595.3, height: 841.9 };
  const counts = new Map<string, { look: UnitLook; count: number }>();
  units.forEach((u, i) => {
    if (u.kind !== "paragraph" || !u.text.trim()) return;
    const { font, size, color, linePoints } = looks[i];
    const look = trimLook({ font, size, color, linePoints });
    const key = JSON.stringify([font, size, color]);
    const seen = counts.get(key);
    if (seen) seen.count += u.text.length;
    else counts.set(key, { look, count: u.text.length });
  });
  const main = [...counts.values()].sort((a, b) => b.count - a.count)[0];
  return {
    source: "pdf",
    page: {
      width: page.width,
      height: page.height,
      top: round(area.y0),
      left: round(area.x0),
      right: round(page.width - area.x1),
      bottom: round(Math.max(36, page.height - area.y1)),
    },
    body: main?.look ?? {},
    header: runningText(source.headers, page.width),
    footer: runningText(source.footers, page.width),
    markdown: source.markdown,
    looks,
    images,
  };
}
