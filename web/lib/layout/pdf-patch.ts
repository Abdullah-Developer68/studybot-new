import type { JSONContent } from "@tiptap/core";
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  type PDFImage,
  PDFName,
  PDFObjectCopier,
  type PDFPage,
  type PDFRef,
  PDFString,
  StandardFonts,
  concatTransformationMatrix,
  drawObject,
  popGraphicsState,
  pushGraphicsState,
  rgb,
} from "pdf-lib";
import { blocksDocx, isUnchanged } from "./docx-patch";
import type { DocxSource } from "./docx-source";
import type { ImageMap } from "./docx-writer";
import {
  type PageContent,
  contentWithin,
  pieceObject,
  readContent,
} from "./pdf-content";
import {
  type OpenPdf,
  type PdfBox,
  type PdfText,
  type Raster,
  openPdf,
} from "./pdf-pages";
import type {
  PdfBand,
  PdfLine,
  PdfPage,
  PdfRegion,
  PdfSource,
} from "./pdf-source";
import {
  type Match,
  type Unit,
  itemNumbers,
  matchUnits,
  unitsOf,
} from "./units";

// Writes an edited document back into the PDF it came from. The original pages are cut into
// strips between paragraphs. Strips nobody edited are placed as they are, edited paragraphs are
// drawn anew in the same font, size and line height, and whatever follows moves up or down.

const SCALE = 2;

type Strip = PdfBox & { page: number };

// A page of the original, or of the newly drawn text
type From = { file: "original" | "blocks"; page: number };

const sheetKey = (from: From) => `${from.file}:${from.page}`;

// Something placed on a page: a strip of the original, or a newly drawn block
type Item = {
  // Unit of the original it is or replaces
  source: number | null;
  unit: Unit;
  height: number;
  // Room above the first and below the last line of text, or around a picture
  above: number;
  below: number;
  lines: number[];
  // Original unit a new block stands next to
  near?: number;
  // Left edge of the column it was made for; `dx` moves it to another column
  left: number;
  draw: (
    page: PDFPage,
    y: number,
    dx: number,
    part?: { from: number; to: number },
  ) => void;
  // Rows where it may be cut to continue on the next page
  cuts: () => number[];
  strip?: Strip;
};

type Cell = { page: number; band: number; column: number; units: number[] };

function pixelSum(r: Raster, x: number, y: number): number {
  const i = (y * r.width + x) * 4;
  return r.data[i] + r.data[i + 1] + r.data[i + 2];
}

// How much one pixel row differs from the row above it; 0 means a safe place to cut
function rowChange(r: Raster, y: number, x0: number, x1: number): number {
  if (y < 1 || y >= r.height) return 0;
  let changed = 0;
  for (let x = Math.max(0, x0); x < Math.min(r.width, x1); x++) {
    if (Math.abs(pixelSum(r, x, y) - pixelSum(r, x, y - 1)) > 36) changed += 1;
  }
  return changed;
}

// Best height to cut between two parts: the middle of the longest quiet stretch
function cutBetween(
  r: Raster,
  from: number,
  to: number,
  x0: number,
  x1: number,
): number {
  if (to - from < 0.5) return (from + to) / 2;
  const a = Math.round(from * SCALE);
  const b = Math.round(to * SCALE);
  let best = { start: a, length: 0 };
  let start = -1;
  let calm = { y: a, change: Infinity };
  for (let y = a; y <= b; y++) {
    const change = rowChange(
      r,
      y,
      Math.round(x0 * SCALE),
      Math.round(x1 * SCALE),
    );
    if (change < calm.change) calm = { y, change };
    if (change === 0) {
      if (start < 0) start = y;
      if (y - start + 1 > best.length) best = { start, length: y - start + 1 };
    } else start = -1;
  }
  if (!best.length) return calm.y / SCALE;
  return (best.start + best.length / 2) / SCALE;
}

function inkBox(r: Raster): PdfBox | null {
  let [x0, y0, x1, y1] = [r.width, r.height, -1, -1];
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) {
      if (pixelSum(r, x, y) > 740) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return y1 < 0
    ? null
    : {
        x0: x0 / SCALE,
        y0: y0 / SCALE,
        x1: (x1 + 1) / SCALE,
        y1: (y1 + 1) / SCALE,
      };
}

const isText = (u: Unit) =>
  ["paragraph", "heading", "listItem", "quote", "code"].includes(u.kind);
const wraps = (u: Unit | undefined) =>
  u?.kind === "image" && /^wrap/.test(String(u.node.attrs?.align ?? ""));

type Block = { unit: number; cell?: { row: number; column: number } };

class PdfPatcher {
  private rasters = new Map<number, Raster>();
  private strips: Strip[] = [];
  private cells: Cell[] = [];
  private cellOf: number[] = [];
  private source: PdfSource;
  private target: Unit[];
  private matches: Array<Match | null>;
  private original: PDFDocument;
  private view: OpenPdf;
  private out!: PDFDocument;
  private blocksPdf: PDFDocument | null = null;
  private blocksView: OpenPdf | null = null;
  private blockAt = new Map<string, number>();
  private images: ImageMap;
  private limit = 0;
  private sourceNumbers: Array<number | null>;
  private targetNumbers: Array<number | null>;

  constructor(params: {
    source: PdfSource;
    target: Unit[];
    matches: Array<Match | null>;
    original: PDFDocument;
    view: OpenPdf;
    images: ImageMap;
  }) {
    this.source = params.source;
    this.target = params.target;
    this.matches = params.matches;
    this.original = params.original;
    this.view = params.view;
    this.images = params.images;
    this.sourceNumbers = itemNumbers(params.source.units);
    this.targetNumbers = itemNumbers(params.target);
  }

  private region(i: number): PdfRegion {
    return this.source.regions[i]!;
  }

  // ---------- Cutting the original ----------

  async prepare() {
    const { pages, regions } = this.source;
    for (let p = 0; p < pages.length; p++) {
      const raster = await this.view.raster(p + 1, SCALE);
      this.rasters.set(p + 1, raster);
      const page = pages[p];
      page.bands.forEach((band, b) => {
        const above = page.bands[b - 1];
        const below = page.bands[b + 1];
        band.columns.forEach((column, c) => {
          const units = column.units.filter((i) => regions[i]);
          const cell: Cell = { page: p + 1, band: b, column: c, units };
          const index = this.cells.push(cell) - 1;
          const left = c ? (band.columns[c - 1].x1 + column.x0) / 2 : 0;
          const next = band.columns[c + 1];
          const right = next ? (column.x1 + next.x0) / 2 : page.width;
          units.forEach((i, k) => {
            this.cellOf[i] = index;
            const region = this.region(i);
            const prev = k ? this.region(units[k - 1]) : null;
            const after =
              k + 1 < units.length ? this.region(units[k + 1]) : null;
            const y0 = prev
              ? this.strips[units[k - 1]].y1
              : above
                ? cutBetween(raster, above.bottom, band.top, 0, page.width)
                : Math.max(
                    0,
                    cutBetween(
                      raster,
                      Math.max(0, region.y0 - 8),
                      region.y0,
                      left,
                      right,
                    ),
                  );
            const y1 = after
              ? cutBetween(raster, region.y1, after.y0, left, right)
              : below
                ? cutBetween(raster, band.bottom, below.top, 0, page.width)
                : this.quietBelow(
                    raster,
                    Math.max(region.y1, band.bottom),
                    left,
                    right,
                    page.height,
                  );
            this.strips[i] = { page: p + 1, x0: left, x1: right, y0, y1 };
          });
        });
      });
    }
    const foot = this.source.footers[0]?.top ?? pages[0].height;
    const bottom = Math.max(...regions.map((r) => r?.y1 ?? 0));
    const margin = Math.min(72, Math.max(36, this.source.area.y0));
    this.limit = Math.max(bottom, Math.min(foot - 6, pages[0].height - margin));
  }

  // First calm rows under the last paragraph, past lines that belong to it
  private quietBelow(
    r: Raster,
    from: number,
    x0: number,
    x1: number,
    height: number,
  ) {
    const end = Math.min(height - 1, from + 24);
    let run = 0;
    for (let y = Math.round(from * SCALE); y < end * SCALE; y++) {
      run = rowChange(r, y, Math.round(x0 * SCALE), Math.round(x1 * SCALE))
        ? 0
        : run + 1;
      if (run >= 5 * SCALE) return (y - run) / SCALE + 1;
    }
    return from + 2;
  }

  // ---------- Drawing ----------

  // Pieces are drawn at the end, all at once, so they can share one copy of the fonts
  private queue: Array<() => void> = [];
  private contents = new Map<
    string,
    { content: PageContent; texts: PdfText[]; resources: PDFDict }
  >();
  private copiers = new Map<string, PDFObjectCopier>();
  private pieces = new Map<string, PDFRef>();

  // Puts part of a page onto an output page with its top left corner at x, y.
  // Text inside `holes` is left out.
  private place(
    from: From,
    box: PdfBox,
    page: PDFPage,
    x: number,
    y: number,
    { scale = 1, holes = [] }: { scale?: number; holes?: PdfBox[] } = {},
  ) {
    if (box.x1 - box.x0 < 0.2 || box.y1 - box.y0 < 0.2) return;
    this.sheets.set(sheetKey(from), from);
    this.queue.push(() => {
      const name = page.node.newXObject("Piece", this.piece(from, box, holes));
      page.pushOperators(
        pushGraphicsState(),
        concatTransformationMatrix(
          scale,
          0,
          0,
          scale,
          x,
          page.getHeight() - y - (box.y1 - box.y0) * scale,
        ),
        drawObject(name),
        popGraphicsState(),
      );
      this.moveLinks(from, box, page, x, y, scale);
    });
  }

  private piece(from: From, box: PdfBox, holes: PdfBox[]): PDFRef {
    const key = `${sheetKey(from)}:${JSON.stringify([box, holes])}`;
    const known = this.pieces.get(key);
    if (known) return known;
    const { content, texts, resources } = this.contents.get(sheetKey(from))!;
    const view = this.fileOf(from)
      .getPage(from.page - 1)
      .getCropBox();
    const top = view.y + view.height;
    const ref = pieceObject(
      this.out.context,
      contentWithin(content, box, holes, texts),
      resources,
      {
        left: view.x + box.x0,
        right: view.x + box.x1,
        top: top - box.y0,
        bottom: top - box.y1,
      },
    );
    this.pieces.set(key, ref);
    return ref;
  }

  private sheets = new Map<string, From>();

  private fileOf(from: From): PDFDocument {
    return from.file === "original" ? this.original : this.blocksPdf!;
  }

  private async drawAll() {
    for (const [key, from] of this.sheets) {
      const pdf = this.fileOf(from);
      const view = from.file === "original" ? this.view : this.blocksView!;
      const content = readContent(pdf.getPage(from.page - 1));
      // One copier per file, so its pages share the same copy of a font
      let copier = this.copiers.get(from.file);
      if (!copier) {
        copier = PDFObjectCopier.for(pdf.context, this.out.context);
        this.copiers.set(from.file, copier);
      }
      this.contents.set(key, {
        content,
        texts: await view.text(from.page),
        resources: copier.copy(content.resources),
      });
    }
    this.queue.forEach((draw) => draw());
  }

  // Links aren't part of what a page draws, so they are carried over on their own
  private moveLinks(
    from: From,
    box: PdfBox,
    page: PDFPage,
    x: number,
    y: number,
    scale: number,
  ) {
    for (const link of this.linksOf(from)) {
      const cx = (link.box.x0 + link.box.x1) / 2;
      const cy = (link.box.y0 + link.box.y1) / 2;
      if (cx < box.x0 || cx > box.x1 || cy < box.y0 || cy > box.y1) continue;
      const height = page.getHeight();
      const left = x + (link.box.x0 - box.x0) * scale;
      const top = y + (link.box.y0 - box.y0) * scale;
      const annot = this.out.context.obj({
        Type: "Annot",
        Subtype: "Link",
        Rect: [
          left,
          height - top - (link.box.y1 - link.box.y0) * scale,
          left + (link.box.x1 - link.box.x0) * scale,
          height - top,
        ],
        Border: [0, 0, 0],
        A: { Type: "Action", S: "URI", URI: PDFString.of(link.url) },
      });
      page.node.addAnnot(this.out.context.register(annot));
    }
  }

  private links = new Map<string, Array<{ box: PdfBox; url: string }>>();

  private linksOf(from: From) {
    const key = sheetKey(from);
    const known = this.links.get(key);
    if (known) return known;
    const out: Array<{ box: PdfBox; url: string }> = [];
    const page = this.fileOf(from).getPage(from.page - 1);
    const view = page.getCropBox();
    const annots = page.node.Annots();
    for (let i = 0; annots && i < annots.size(); i++) {
      const annot = annots.lookupMaybe(i, PDFDict);
      const action = annot?.lookupMaybe(PDFName.of("A"), PDFDict);
      const uri = action?.lookup(PDFName.of("URI"));
      const rect = annot
        ?.lookupMaybe(PDFName.of("Rect"), PDFArray)
        ?.asRectangle();
      if (!rect || !(uri instanceof PDFString || uri instanceof PDFHexString)) {
        continue;
      }
      const top = view.y + view.height;
      out.push({
        url: uri.decodeText(),
        box: {
          x0: rect.x - view.x,
          x1: rect.x + rect.width - view.x,
          y0: top - rect.y - rect.height,
          y1: top - rect.y,
        },
      });
    }
    this.links.set(key, out);
    return out;
  }

  // ---------- Items ----------

  private lineCuts(lines: PdfLine[], raster: Raster, box: PdfBox): number[] {
    const out: number[] = [];
    // At least two lines stay together at the top and the bottom of a page
    for (let i = 1; i < lines.length - 2; i++) {
      const pitch = lines[i + 1].baseline - lines[i].baseline;
      if (pitch < 4) continue;
      out.push(
        cutBetween(
          raster,
          lines[i].baseline + pitch * 0.12,
          lines[i].baseline + pitch * 0.45,
          box.x0,
          box.x1,
        ) - box.y0,
      );
    }
    return out;
  }

  private stripItem(i: number, unit: Unit): Item {
    const strip = this.strips[i];
    const region = this.region(i);
    const first = region.lines[0]?.baseline;
    const last = region.lines.at(-1)?.baseline;
    const text = isText(unit) && first !== undefined;
    return {
      source: i,
      unit,
      strip,
      height: strip.y1 - strip.y0,
      above: text ? first - strip.y0 : region.y0 - strip.y0,
      below: text ? strip.y1 - last! : strip.y1 - region.y1,
      lines: region.lines.map((l) => l.baseline - strip.y0),
      cuts: () =>
        text
          ? this.lineCuts(region.lines, this.rasters.get(strip.page)!, strip)
          : [],
      left: this.columnOf(this.cellOf[i]).x0,
      draw: (page, y, dx, part) => {
        const from = part?.from ?? 0;
        const to = part?.to ?? strip.y1 - strip.y0;
        this.place(
          { file: "original", page: strip.page },
          { ...strip, y0: strip.y0 + from, y1: strip.y0 + to },
          page,
          strip.x0 + dx,
          y,
        );
      },
    };
  }

  // A picture of the file that was resized or moved to another side
  private pictureItem(
    i: number,
    unit: Unit,
    column: { x0: number; x1: number },
  ): Item {
    const region = this.region(i);
    const was = this.source.units[i].node.attrs ?? {};
    const now = unit.node.attrs ?? {};
    const scale = Math.min(
      (Number(now.width) || Number(was.width) || 1) / (Number(was.width) || 1),
      (column.x1 - column.x0) / (region.x1 - region.x0),
    );
    const width = (region.x1 - region.x0) * scale;
    const height = (region.y1 - region.y0) * scale;
    const strip = this.strips[i];
    const x =
      now.align === was.align
        ? now.align === "center"
          ? (region.x0 + region.x1 - width) / 2
          : now.align === "right"
            ? region.x1 - width
            : region.x0
        : sideOf(String(now.align), column, width);
    const above = Math.max(4, region.y0 - strip.y0);
    const below = Math.max(4, strip.y1 - region.y1);
    return {
      source: i,
      unit,
      height: above + height + below,
      above,
      below,
      lines: [],
      cuts: () => [],
      left: column.x0,
      draw: (page, y, dx) =>
        this.place(
          { file: "original", page: region.page },
          region,
          page,
          x + dx,
          y + above,
          { scale },
        ),
    };
  }

  private newPictureItem(
    unit: Unit,
    image: PDFImage,
    column: { x0: number; x1: number },
  ): Item {
    const wanted = (Number(unit.node.attrs?.width) || image.width) * 0.75;
    const width = Math.min(wanted, column.x1 - column.x0);
    const height = Math.min(
      (image.height / image.width) * width,
      this.limit - this.source.area.y0,
    );
    const x = sideOf(String(unit.node.attrs?.align ?? "center"), column, width);
    return {
      source: null,
      unit,
      height: height + 16,
      above: 8,
      below: 8,
      lines: [],
      cuts: () => [],
      left: column.x0,
      draw: (page, y, dx) => {
        this.queue.push(() =>
          page.drawImage(image, {
            x: x + dx,
            y: page.getHeight() - y - 8 - height,
            width,
            height,
          }),
        );
      },
    };
  }

  private async blockItem(
    t: number,
    source: number | null,
    near: number,
    cell: number,
  ): Promise<Item | null> {
    const index = this.blockAt.get(String(t));
    if (index === undefined || !this.blocksView) return null;
    const raster = await this.blocksView.raster(index, SCALE);
    const ink = inkBox(raster);
    if (!ink) return null;
    const texts = await this.blocksView.text(index);
    const baselines = [
      ...new Set(
        texts
          .filter((x) => x.text.trim())
          .map((x) => Math.round(x.baseline * 10) / 10),
      ),
    ].sort((a, b) => a - b);
    // Raised and lowered characters are not lines of their own
    const lines = baselines.filter((b, i) => !i || b - baselines[i - 1] > 5);
    const unit = this.target[t];
    const text = isText(unit) && lines.length > 0;
    const pads = this.pads(unit, source, near);
    const top = text ? lines[0] - pads.above : ink.y0 - pads.above;
    // Text beside a taller picture ends where the picture does
    const floats = text && wraps(this.target[t - 1]);
    const end = text
      ? Math.max(lines.at(-1)! + pads.below, floats ? ink.y1 + 4 : 0)
      : ink.y1 + pads.below;
    const height = end - top;
    const box = { x0: 0, x1: raster.width / SCALE };
    const asLines: PdfLine[] = lines.map((b) => ({
      baseline: b,
      top: b - 8,
      bottom: b + 2,
      x0: 0,
      x1: box.x1,
    }));
    const marker = lines.length ? this.marker(t, source, near) : null;
    return {
      source,
      unit,
      near,
      height,
      above: pads.above,
      below: text ? end - lines.at(-1)! : pads.below,
      lines: lines.map((b) => b - top),
      cuts: () =>
        text && !floats
          ? this.lineCuts(asLines, raster, { ...box, y0: top, y1: end })
          : [],
      left: this.columnOf(cell).x0,
      draw: (page, y, dx, part) => {
        // The block's own page has room above, so its pad may reach past the ink safely
        const from = Math.max(
          top + (part?.from ?? 0),
          Math.min(ink.y0 - 1, top + (part?.from ?? 0)),
          0,
        );
        const to = top + (part?.to ?? height);
        const visible = part
          ? { y0: Math.max(0, top + part.from), y1: to }
          : {
              y0: Math.max(0, Math.min(ink.y0 - 1, from)),
              y1: Math.max(ink.y1 + 1, Math.min(to, ink.y1 + 1)),
            };
        const x0 = marker ? marker.box.x1 : 0;
        this.place(
          { file: "blocks", page: index },
          { x0, x1: box.x1, ...visible },
          page,
          x0 + dx,
          y + (visible.y0 - top) - (part?.from ?? 0),
        );
        if (!marker || part?.from) return;
        this.place(
          { file: "original", page: marker.page },
          marker.box,
          page,
          marker.box.x0 + dx,
          y + (lines[0] - top) - (marker.baseline - marker.box.y0),
        );
      },
    };
  }

  // The bullet or number of a redrawn list item, cut from the original so it stays the same
  private marker(t: number, source: number | null, near: number) {
    const unit = this.target[t];
    if (unit.kind !== "listItem") return null;
    const like = source ?? this.like(unit, near);
    if (like === null || !this.source.looks[like].label) return null;
    if (this.sourceNumbers[like] !== this.targetNumbers[t]) return null;
    const region = this.region(like);
    const line = region.lines[0];
    if (!line) return null;
    const strip = this.strips[like];
    return {
      page: strip.page,
      baseline: line.baseline,
      box: {
        x0: strip.x0,
        x1: region.x0 - 0.6,
        y0: Math.max(strip.y0, line.top - 1),
        y1: Math.min(strip.y1, line.bottom + 1),
      },
    };
  }

  // The original unit a new one resembles most: same kind, body look, close by
  private like(unit: Unit, near: number): number | null {
    const { units, regions, looks } = this.source;
    const align = (u: Unit) => u.node.attrs?.textAlign ?? "left";
    const same = units
      .map((_, i) => i)
      .filter(
        (i) =>
          regions[i] &&
          units[i].kind === unit.kind &&
          units[i].level === unit.level &&
          units[i].ordered === unit.ordered &&
          (regions[i]!.lines.length > 0 || !isText(unit)),
      );
    if (!same.length) return null;
    const body = this.bodySize;
    const pool = [
      same.filter(
        (i) => looks[i].size === body && align(units[i]) === align(unit),
      ),
      same.filter(
        (i) =>
          looks[i].size === body &&
          align(unit) === "left" &&
          align(units[i]) === "justify",
      ),
      same,
    ].find((list) => list.length)!;
    return pool.reduce((a, b) =>
      Math.abs(b - near) < Math.abs(a - near) ? b : a,
    );
  }

  private get bodySize(): number | undefined {
    const counts = new Map<number, number>();
    this.source.units.forEach((u, i) => {
      const size = this.source.looks[i].size;
      if (u.kind !== "paragraph" || !size) return;
      counts.set(size, (counts.get(size) ?? 0) + u.text.length);
    });
    return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  }

  // Room around a drawn block: what the original had there, or what its kind usually has
  private pads(unit: Unit, source: number | null, near: number) {
    const text = isText(unit);
    const from = source ?? this.like(unit, near);
    if (from === null || !this.source.regions[from]) {
      return text ? { above: 14, below: 6 } : { above: 6, below: 6 };
    }
    const strip = this.strips[from];
    const region = this.region(from);
    if (text && region.lines.length) {
      return {
        above: region.lines[0].baseline - strip.y0,
        below: strip.y1 - region.lines.at(-1)!.baseline,
      };
    }
    return {
      above: Math.max(2, region.y0 - strip.y0),
      below: Math.max(2, strip.y1 - region.y1),
    };
  }

  // Distance between two neighbours of the original: last to first line for text, else edges
  private distance(a: number, b: number): number {
    const [x, y] = [this.region(a), this.region(b)];
    const from = isText(this.source.units[a]) ? x.lines.at(-1)?.baseline : x.y1;
    const to = isText(this.source.units[b]) ? y.lines[0]?.baseline : y.y0;
    return (to ?? y.y0) - (from ?? x.y1);
  }

  // Extra room to leave between two items that weren't neighbours in the original
  private lead(prev: Item, next: Item): number {
    const { units, regions, looks } = this.source;
    const a = prev.source;
    const b = next.source;
    if (a !== null && b === a + 1 && this.cellOf[a] === this.cellOf[b])
      return 0;
    const have = prev.below + next.above;
    const near = b ?? a ?? prev.near ?? next.near ?? 0;
    const alike = (u: Unit, v: Unit) =>
      u.kind === v.kind && u.level === v.level && u.ordered === v.ordered;
    const beside = units
      .map((_, i) => i)
      .filter((i) => regions[i] && regions[i + 1])
      .filter((i) => this.cellOf[i] === this.cellOf[i + 1])
      .filter((i) => alike(units[i + 1], next.unit));
    let pairs = beside.filter((i) => alike(units[i], prev.unit));
    // Text stands under a heading of any level in much the same way
    if (!pairs.length && prev.unit.kind === "heading") {
      pairs = beside.filter((i) => units[i].kind === "heading");
    }
    if (pairs.length) {
      const size = this.bodySize;
      const usual = pairs.filter(
        (i) =>
          (units[i].kind !== "paragraph" || looks[i].size === size) &&
          (units[i + 1].kind !== "paragraph" || looks[i + 1].size === size),
      );
      const at = (usual.length ? usual : pairs).reduce((x, y) =>
        Math.abs(y - near) < Math.abs(x - near) ? y : x,
      );
      return Math.min(this.distance(at, at + 1), 80) - have;
    }
    if (isText(prev.unit) && isText(next.unit)) {
      const like = b ?? this.like(next.unit, near);
      const look = like === null ? undefined : looks[like];
      const pitch = look?.linePoints ?? 14;
      const gap = look ? (look.before ?? 0) : pitch * 0.4;
      return pitch + Math.min(gap, 40) - have;
    }
    return Math.max(0, 10 - have);
  }

  // ---------- Placing ----------

  // True when a page ended only because it was full, so text would flow on
  private fullPage(p: number): boolean {
    const last = this.cells.filter((c) => c.page === p).at(-1);
    const next = this.source.units.findIndex(
      (_, i) => this.source.regions[i]?.page === p + 1,
    );
    if (!last?.units.length || next < 0) return false;
    const end = Math.max(...last.units.map((i) => this.region(i).y1));
    const region = this.region(next);
    const unit = this.source.units[next];
    const pitch = this.source.looks[next].linePoints ?? 14;
    let need = pitch * 1.6;
    if (isText(unit)) need += region.lines.length > 1 ? pitch : 0;
    else need = region.y1 - region.y0 + 8;
    if (unit.kind === "heading") need += pitch * 2;
    return end + need > this.limit;
  }

  async run(blocks: Uint8Array | null, order: Block[]): Promise<Uint8Array> {
    this.out = await PDFDocument.create();
    if (blocks) {
      this.blocksPdf = await PDFDocument.load(blocks);
      this.blocksView = await openPdf(blocks);
      order.forEach((b, i) =>
        this.blockAt.set(
          b.cell ? `${b.unit}:${b.cell.row}:${b.cell.column}` : String(b.unit),
          i + 1,
        ),
      );
    }
    const perCell: Item[][] = this.cells.map(() => []);
    let cell = 0;
    let near = 0;
    for (let t = 0; t < this.target.length; t++) {
      const unit = this.target[t];
      const match = this.matches[t];
      const inPlace =
        match && !match.moved && this.source.regions[match.source];
      if (inPlace) {
        cell = this.cellOf[match.source];
        near = match.source;
      }
      if (unit.kind === "pageBreak") {
        perCell[cell]?.push(pageBreakItem(unit));
        continue;
      }
      const item = await this.itemFor(t, cell, near);
      if (item) perCell[cell]?.push(item);
    }
    await this.layout(perCell);
    await this.drawAll();
    await this.blocksView?.close();
    return this.out.save();
  }

  private columnOf(cell: number): { x0: number; x1: number } {
    const at = this.cells[cell];
    const band = this.source.pages[at.page - 1].bands[at.band];
    if (band.columns.length === 1) return this.source.area;
    return band.columns[at.column];
  }

  private async itemFor(
    t: number,
    cell: number,
    near: number,
  ): Promise<Item | null> {
    const unit = this.target[t];
    const match = this.matches[t];
    const known =
      match && this.source.regions[match.source] ? match.source : null;
    const drawnAsBlock = this.blockAt.has(String(t));
    if (known !== null && match!.exact && !drawnAsBlock)
      return this.stripItem(known, unit);
    if (unit.kind === "image") {
      // Text flows around it, so it is part of the paragraph that follows
      if (wraps(unit) && isText(this.target[t + 1] ?? unit)) return null;
      const column = this.columnOf(cell);
      if (known !== null) return this.pictureItem(known, unit, column);
      const data = this.images.get(String(unit.node.attrs?.src ?? ""));
      if (!data || data.ext === "gif") return null;
      const image =
        data.ext === "png"
          ? await this.out.embedPng(data.bytes)
          : await this.out.embedJpg(data.bytes);
      return this.newPictureItem(unit, image, column);
    }
    if (unit.kind === "table" && known !== null) {
      const patched = await this.patchedCells(t, known);
      if (patched) return patched;
    }
    return this.blockItem(t, known, near, cell);
  }

  // A table where only some cells changed: the table stays, those cells are written over
  private async patchedCells(t: number, source: number): Promise<Item | null> {
    const cells = [...this.blockAt.entries()].filter(([k]) =>
      k.startsWith(`${t}:`),
    );
    if (!cells.length || !this.blocksView) return null;
    const base = this.stripItem(source, this.target[t]);
    const region = this.region(source);
    const strip = this.strips[source];
    const raster = this.rasters.get(region.page)!;
    const holes: PdfBox[] = [];
    const covers: Array<(page: PDFPage, y: number, dx: number) => void> = [];
    for (const [key, index] of cells) {
      const [, row, column] = key.split(":").map(Number);
      const spot = region.cells?.[row]?.[column];
      const texts = (await this.blocksView.text(index)).filter((x) =>
        x.text.trim(),
      );
      const drawn = inkBox(await this.blocksView.raster(index, SCALE));
      const line = spot?.lines[0];
      const model =
        line ?? region.cells?.[row]?.find((c) => c.lines[0])?.lines[0];
      if (!spot || !model) return null;
      const old = this.cellText(raster, spot, model.baseline);
      const [r, g, b] = old.color;
      holes.push({ x0: spot.x0, x1: spot.x1, y0: old.y0, y1: old.y1 });
      covers.push((page, y, dx) => {
        const height = page.getHeight();
        const bottom = y + old.y1 - strip.y0;
        this.queue.push(() =>
          page.drawRectangle({
            x: spot.x0 + 1.4 + dx,
            y: height - bottom,
            width: spot.x1 - spot.x0 - 2.8,
            height: old.y1 - old.y0,
            color: rgb(r, g, b),
          }),
        );
        if (!drawn || !texts.length) return;
        const first = Math.min(...texts.map((x) => x.baseline));
        const box = {
          x0: spot.x0,
          x1: spot.x1,
          y0: drawn.y0 - 1,
          y1: drawn.y1 + 1,
        };
        this.place(
          { file: "blocks", page: index },
          box,
          page,
          spot.x0 + dx,
          y + (model.baseline - strip.y0) - (first - box.y0),
        );
      });
    }
    return {
      ...base,
      strip: undefined,
      draw: (page, y, dx) => {
        this.place(
          { file: "original", page: strip.page },
          strip,
          page,
          strip.x0 + dx,
          y,
          { holes },
        );
        for (const cover of covers) cover(page, y, dx);
      },
    };
  }

  // Rows a cell's line of text covers, without the borders around it, and the cell's colour
  private cellText(
    r: Raster,
    spot: { x0: number; x1: number },
    baseline: number,
  ) {
    const from = Math.round((spot.x0 + 2) * SCALE);
    const to = Math.round((spot.x1 - 2) * SCALE);
    const plain = (y: number) => {
      const first = pixelSum(r, from, y);
      for (let x = from + 1; x < to; x++) {
        if (Math.abs(pixelSum(r, x, y) - first) > 12) return false;
      }
      return true;
    };
    const middle = Math.round((baseline - 2) * SCALE);
    let top = middle;
    while (top > middle - 30 * SCALE && !plain(top)) top -= 1;
    let bottom = middle;
    while (bottom < middle + 12 * SCALE && !plain(bottom)) bottom += 1;
    const at = (top * r.width + from) * 4;
    return {
      y0: top / SCALE,
      y1: (bottom + 1) / SCALE,
      color: [0, 1, 2].map((k) => (r.data[at + k] ?? 255) / 255),
    };
  }

  private async layout(perCell: Item[][]) {
    const { pages, area } = this.source;
    const copies = await this.out.copyPages(
      this.original,
      pages.map((_, i) => i),
    );
    let carry: Item[] = [];
    let count = 0;

    const newPage = async (base: number): Promise<PDFPage> => {
      const { width, height } = pages[base - 1];
      const page = this.out.addPage([width, height]);
      count += 1;
      await this.furniture(page, Math.min(count, pages.length), count);
      return page;
    };
    const runs: Array<{ page: PDFPage; strip: Strip; y: number; dx: number }> =
      [];
    const drawItem = (item: Item, page: PDFPage, y: number, dx: number) => {
      if (!item.strip) {
        item.draw(page, y, dx);
        return;
      }
      // Neighbouring strips that stay together are placed in one piece
      const last = runs.at(-1);
      const s = item.strip;
      if (
        last &&
        last.page === page &&
        last.dx === dx &&
        last.strip.page === s.page &&
        last.strip.x0 === s.x0 &&
        last.strip.x1 === s.x1 &&
        Math.abs(last.strip.y1 - s.y0) < 0.01 &&
        Math.abs(last.y + (last.strip.y1 - last.strip.y0) - y) < 0.01
      ) {
        last.strip = { ...last.strip, y1: s.y1 };
        return;
      }
      runs.push({ page, strip: { ...s }, y, dx });
    };

    // Places items down a column and returns those that didn't fit
    const fill = (
      items: Item[],
      page: PDFPage,
      top: number,
      atPageTop: boolean,
      limit: number,
      left: number,
    ): { end: number; rest: Item[] } => {
      let y = top;
      let prev: Item | null = null;
      for (let k = 0; k < items.length; k++) {
        const item = items[k];
        const dx = left - item.left;
        if (item.unit.kind === "pageBreak") {
          return { end: y, rest: items.slice(k + 1) };
        }
        if (prev) y += this.lead(prev, item);
        else if (atPageTop) y = Math.max(0, y - this.topPad(item));
        const content =
          item.height -
          (isText(item.unit) ? Math.max(0, item.below - 4) : item.below);
        const next = items[k + 1];
        const keep =
          item.unit.kind === "heading" && next
            ? item.height + Math.min(next.height, 40)
            : content;
        const fits = y + content <= limit + 0.6;
        const alone = !prev && atPageTop;
        if (
          (fits && y + keep <= limit + 0.6) ||
          (alone && !item.cuts().length)
        ) {
          drawItem(item, page, y, dx);
          y += item.height;
          prev = item;
          continue;
        }
        const cut = fits
          ? undefined
          : item.cuts().findLast((c) => y + c <= limit + 0.6);
        if (cut === undefined) {
          if (alone) {
            item.draw(page, y, dx);
            y += item.height;
            prev = item;
            continue;
          }
          return { end: y, rest: items.slice(k) };
        }
        item.draw(page, y, dx, { from: 0, to: cut });
        return {
          end: y + cut,
          rest: [remainder(item, cut), ...items.slice(k + 1)],
        };
      }
      return { end: y, rest: [] };
    };
    const spill = async (base: number) => {
      let guard = 0;
      while (carry.length && guard++ < 200) {
        const page = await newPage(base);
        const before = carry;
        const last = this.cells.findLastIndex((c) => c.page === base);
        const across = this.cells
          .map((c, i) => ({ c, i }))
          .filter(
            ({ c }) => c.page === base && c.band === this.cells[last]?.band,
          );
        // A page of columns goes on as a page of columns
        for (const { i } of across.length ? across : [{ i: 0 }]) {
          const { x0 } = this.columnOf(i);
          carry = fill(carry, page, area.y0, true, this.limit, x0).rest;
        }
        if (carry.length === before.length && carry[0] === before[0]) break;
      }
    };

    for (let p = 1; p <= pages.length; p++) {
      const cells = this.cells
        .map((c, i) => ({
          ...c,
          items: perCell[i],
          left: this.columnOf(i).x0,
        }))
        .filter((c) => c.page === p);
      if (carry.length && !this.fullPage(p - 1)) await spill(p - 1);
      const intact =
        !carry.length &&
        count === p - 1 &&
        cells.every(
          (c) =>
            c.items.length === c.units.length &&
            c.items.every(
              (item, k) => item.strip && item.source === c.units[k],
            ),
        );
      if (intact) {
        this.out.addPage(copies[p - 1]);
        count += 1;
        continue;
      }
      // Nothing is left of this page
      if (!carry.length && cells.length && cells.every((c) => !c.items.length))
        continue;
      const page = await newPage(p);
      let shift = 0;
      let overflow: Item[] = [];
      const bands = pages[p - 1].bands;
      for (let b = 0; b < bands.length; b++) {
        const columns = cells.filter((c) => c.band === b);
        if (overflow.length) {
          overflow.push(...columns.flatMap((c) => c.items));
          continue;
        }
        const top = Math.min(
          ...columns.flatMap((c) => c.units.map((i) => this.strips[i].y0)),
        );
        const bottom = Math.max(
          ...columns.flatMap((c) => c.units.map((i) => this.strips[i].y1)),
        );
        if (!Number.isFinite(top)) continue;
        // Where the first line of a column stands
        const start = Math.min(
          ...columns.flatMap((c) => c.units.map((i) => this.region(i).y0)),
        );
        let end = top + shift;
        let pushed: Item[] = [];
        columns.forEach((c, k) => {
          let items = c.items;
          let from = c.units.length
            ? this.strips[c.units[0]].y0 + shift
            : top + shift;
          let atTop = false;
          if (b === 0 && k === 0 && carry.length) {
            items = [...carry, ...items];
            carry = [];
            from = area.y0;
            atTop = true;
          } else if (pushed.length) {
            // Text that no longer fits in one column goes on in the next
            items = [...pushed, ...items];
            from = start + shift;
            atTop = true;
          } else if (c.items[0] && c.items[0].source !== c.units[0]) {
            from =
              (c.units.length ? this.region(c.units[0]).y0 : start) + shift;
            atTop = true;
          }
          pushed = [];
          const limit = Math.max(
            this.limit,
            ...c.units.map((i) => this.region(i).y1),
          );
          const filled = fill(items, page, from, atTop, limit, c.left);
          end = Math.max(end, filled.end);
          pushed = filled.rest;
        });
        overflow = pushed;
        shift += end - (bottom + shift);
      }
      carry = overflow;
    }
    if (carry.length) await spill(pages.length);
    for (const { page, strip, y, dx } of runs) {
      this.place(
        { file: "original", page: strip.page },
        strip,
        page,
        strip.x0 + dx,
        y,
      );
    }
    if (!this.out.getPageCount()) await newPage(1);
  }

  // Blank room above a unit's first line that shouldn't show at the top of a page
  private topPad(item: Item): number {
    if (!isText(item.unit)) return item.above;
    const look =
      item.source !== null ? this.source.looks[item.source] : undefined;
    return Math.max(0, item.above - (look?.size ?? 11) * 0.9);
  }

  // Everything around the text: running heads, page numbers, rules and logos
  private async furniture(page: PDFPage, from: number, number: number) {
    const { pages, regions } = this.source;
    const own = regions.filter((r): r is PdfRegion => r?.page === from);
    const strips = this.strips.filter((s) => s?.page === from);
    const { width, height } = pages[from - 1];
    const top = strips.length ? Math.min(...strips.map((s) => s.y0)) : height;
    const bottom = strips.length
      ? Math.max(...strips.map((s) => s.y1))
      : height;
    // An added page repeats the last page's edges with its own number
    const digits = new RegExp(`(^|\\D)${from}(?=\\D|$)`);
    const texts =
      number === from || !own.length
        ? []
        : (await this.view.text(from)).filter(
            (t) =>
              (t.baseline < top || t.baseline - t.size > bottom) &&
              digits.test(t.text),
          );
    const holes = texts.map((t) => ({
      x0: t.x - 0.5,
      x1: t.x + t.width,
      y0: t.baseline - 1,
      y1: t.baseline + 1,
    }));
    const place = (y0: number, y1: number) =>
      this.place(
        { file: "original", page: from },
        { x0: 0, x1: width, y0, y1 },
        page,
        0,
        y0,
        { holes },
      );
    place(0, top);
    place(bottom, height);
    if (!texts.length) return;
    const font = await this.out.embedFont(StandardFonts.TimesRoman);
    this.queue.push(() => {
      for (const t of texts) {
        page.drawRectangle({
          x: t.x - 0.5,
          y: height - t.baseline - t.size * 0.25,
          width: t.width + 1,
          height: t.size * 1.15,
          color: rgb(1, 1, 1),
        });
        const text = t.text.replace(digits, `$1${number}`);
        const room = font.widthOfTextAtSize(text, t.size);
        page.drawText(text, {
          // Keeps a centred or right-hand number where it was
          x: t.x + (t.x > width * 0.4 ? t.width - room : 0),
          y: height - t.baseline,
          size: t.size,
          font,
        });
      }
    });
  }
}

// Neighbouring one-column parts of a page belong together, and a page whose text only fills the
// first of the document's columns still has the others
function withColumns(source: PdfSource): PdfPage[] {
  const grid = source.pages
    .flatMap((p) => p.bands)
    .filter((b) => b.columns.length > 1)
    .sort((a, b) => b.bottom - b.top - (a.bottom - a.top))[0]?.columns;
  const inFirst = (column: PdfBand["columns"][number]) =>
    !!grid &&
    column.x0 >= grid[0].x0 - 6 &&
    column.x1 <= grid[0].x1 + 6 &&
    column.units.length > 0;
  const long = (units: number[]) =>
    units.some((i) => (source.regions[i]?.lines.length ?? 0) > 1);
  return source.pages.map((page) => {
    const bands: PdfBand[] = [];
    let from = page.bands.length;
    while (
      from > 0 &&
      page.bands[from - 1].columns.length === 1 &&
      inFirst(page.bands[from - 1].columns[0])
    ) {
      from -= 1;
    }
    if (!long(page.bands.slice(from).flatMap((b) => b.columns[0].units))) {
      from = page.bands.length;
    }
    page.bands.forEach((band, i) => {
      const last = bands.at(-1);
      const joins =
        last &&
        band.columns.length === 1 &&
        last.columns.length === 1 &&
        i !== from;
      if (!joins) {
        bands.push({ ...band, columns: band.columns.map((c) => ({ ...c })) });
        return;
      }
      const [a] = last.columns;
      const [b] = band.columns;
      last.bottom = band.bottom;
      last.columns = [
        {
          x0: Math.min(a.x0, b.x0),
          x1: Math.max(a.x1, b.x1),
          units: [...a.units, ...b.units],
        },
      ];
    });
    const last = bands.at(-1);
    if (grid && last && from < page.bands.length) {
      const units = last.columns[0].units;
      last.columns = grid.map(({ x0, x1 }, i) => ({
        x0,
        x1,
        units: i ? [] : units,
      }));
    }
    return { ...page, bands };
  });
}

function sideOf(
  align: string,
  column: { x0: number; x1: number },
  width: number,
) {
  if (align.endsWith("left")) return column.x0;
  if (align.endsWith("right")) return column.x1 - width;
  return (column.x0 + column.x1 - width) / 2;
}

function pageBreakItem(unit: Unit): Item {
  return {
    source: null,
    unit,
    height: 0,
    above: 0,
    below: 0,
    lines: [],
    left: 0,
    cuts: () => [],
    draw: () => {},
  };
}

// What is left of a paragraph after its first lines went onto the page before
function remainder(item: Item, cut: number): Item {
  return {
    ...item,
    strip: undefined,
    height: item.height - cut,
    above: (item.lines.find((l) => l > cut) ?? cut) - cut,
    lines: item.lines.filter((l) => l > cut).map((l) => l - cut),
    cuts: () =>
      item
        .cuts()
        .filter((c) => c > cut + 1)
        .map((c) => c - cut),
    draw: (page, y, dx, part) =>
      item.draw(page, y, dx, {
        from: cut + (part?.from ?? 0),
        to: cut + (part?.to ?? item.height - cut),
      }),
  };
}

// Units and cells that have to be drawn anew
function changedBlocks(
  source: PdfSource,
  target: Unit[],
  matches: Array<Match | null>,
): Block[] {
  const out: Block[] = [];
  const before = itemNumbers(source.units);
  const after = itemNumbers(target);
  target.forEach((unit, t) => {
    const match = matches[t];
    const known = match && source.regions[match.source];
    if (unit.kind === "image" || unit.kind === "pageBreak") return;
    const wrapped = wraps(target[t - 1]) && isText(unit);
    const renumbered = match && before[match.source] !== after[t];
    if (known && match.exact && !wrapped && !renumbered) return;
    if (unit.kind === "table" && known) {
      const cells = changedCells(source.units[match.source], unit);
      const roomy = cells?.every(
        (c) => (known.cells?.[c.row]?.[c.column]?.lines.length ?? 0) <= 1,
      );
      if (cells && roomy) {
        out.push(...cells.map((cell) => ({ unit: t, cell })));
        return;
      }
    }
    out.push({ unit: t });
  });
  return out;
}

// Cells whose text changed, or null when the table's shape or widths did
function changedCells(before: Unit, after: Unit) {
  const a = before.node.content ?? [];
  const b = after.node.content ?? [];
  if (a.length !== b.length) return null;
  const out: Array<{ row: number; column: number }> = [];
  for (let r = 0; r < a.length; r++) {
    const x = a[r].content ?? [];
    const y = b[r].content ?? [];
    if (x.length !== y.length) return null;
    for (let c = 0; c < x.length; c++) {
      const shape = (n: JSONContent) =>
        JSON.stringify([
          n.attrs?.colspan ?? 1,
          n.attrs?.rowspan ?? 1,
          n.attrs?.colwidth,
        ]);
      if (shape(x[c]) !== shape(y[c])) return null;
      if (
        JSON.stringify(x[c].content ?? []) !==
        JSON.stringify(y[c].content ?? [])
      ) {
        out.push({ row: r, column: c });
      }
    }
  }
  return out;
}

export async function patchPdf(params: {
  source: PdfSource;
  bytes: Uint8Array;
  content: JSONContent;
  images: ImageMap;
  // The same document as a Word file, which says how redrawn text should look
  shell: DocxSource;
  print: (docx: Uint8Array) => Promise<Uint8Array | null>;
}): Promise<Uint8Array | null> {
  const { bytes, images } = params;
  const source = { ...params.source, pages: withColumns(params.source) };
  const target = unitsOf(params.content);
  if (isUnchanged(source.units, target)) return bytes;
  const original = await PDFDocument.load(bytes, { ignoreEncryption: false });
  // Turned pages would need every position turned too; the Word route handles them
  if (original.getPages().some((p) => p.getRotation().angle % 360 !== 0)) {
    return null;
  }
  const matches = matchUnits(source.units, target);
  const blocks = changedBlocks(source, target, matches);
  let printed: Uint8Array | null = null;
  if (blocks.length) {
    // New text goes into the column of the text above it
    let last = 0;
    const near = target.map((_, t) => {
      const match = matches[t];
      if (match && !match.moved && source.regions[match.source])
        last = match.source;
      return last;
    });
    const page = source.pages[0];
    const docx = blocksDocx({
      source: params.shell,
      target,
      images,
      blocks: blocks.map((b) => {
        const home = near[b.unit];
        const region = source.regions[home];
        const own = source.pages[(region?.page ?? 1) - 1];
        const band = own.bands.find((x) =>
          x.columns.some((c) => c.units.includes(home)),
        );
        const column = band?.columns.find((c) => c.units.includes(home));
        const single = !band || band.columns.length === 1;
        const spot = b.cell && region?.cells?.[b.cell.row]?.[b.cell.column];
        const line = spot?.lines[0];
        const x0 = spot
          ? Math.min(line?.x0 ?? spot.x0 + 5.4, spot.x0 + 5.4)
          : single
            ? source.area.x0
            : column!.x0;
        const x1 = spot ? spot.x1 - 3 : single ? source.area.x1 : column!.x1;
        return {
          ...b,
          width: own.width || page.width,
          left: x0,
          right: Math.max(0, (own.width || page.width) - x1),
        };
      }),
    });
    printed = await params.print(docx);
    if (!printed) return null;
  }
  const view = await openPdf(bytes);
  try {
    const patcher = new PdfPatcher({
      source,
      target,
      matches,
      original,
      view,
      images,
    });
    await patcher.prepare();
    return await patcher.run(printed, blocks);
  } finally {
    await view.close();
  }
}
