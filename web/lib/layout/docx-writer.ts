import type { JSONContent } from "@tiptap/core";
import type { Document, Element } from "@xmldom/xmldom";
import {
  PIC,
  REL_IMAGE,
  REL_LINK,
  REL_NUMBERING,
  REL_STYLES,
  W,
  WP,
  type DocumentRels,
  type Pkg,
  all,
  children,
  declareNamespaces,
  ensureContentType,
  esc,
  parseXml,
  readPart,
  serialize,
  wAttr,
  writePart,
} from "./ooxml";
import type { ImageAlign } from "@/lib/editor/document-schema";
import { unitsOf, type Unit } from "./units";

// Writes editor content as WordprocessingML, using the Word styles of the target file.

export type Run = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  code?: boolean;
  sub?: boolean;
  sup?: boolean;
  link?: string;
  lineBreak?: boolean;
};

export type Align = "left" | "center" | "right" | "justify";

export type TableCell = {
  paragraphs: Array<{ runs: Run[]; align?: Align }>;
  colspan: number;
  rowspan: number;
  width: number | null;
};

export type Block =
  | {
      kind: "title" | "heading" | "paragraph" | "quote";
      level?: number;
      runs: Run[];
      align?: Align;
    }
  | {
      kind: "listItem";
      ordered: boolean;
      level: number;
      listId: number;
      listStart?: number;
      listStyle?: string;
      runs: Run[];
    }
  | { kind: "table"; rows: Array<{ header: boolean; cells: TableCell[] }> }
  | {
      kind: "image";
      src: string;
      alt: string;
      width: number | null;
      align: ImageAlign;
    }
  | { kind: "code"; text: string }
  | { kind: "pageBreak" }
  | { kind: "rule" };

// Picture data by the address used in the document
export type ImageData = {
  bytes: Uint8Array;
  ext: "png" | "jpeg" | "gif";
  width: number;
  height: number;
};
export type ImageMap = Map<string, ImageData>;

// ---------- Editor content -> blocks ----------

export function runsFromInline(nodes: JSONContent[] | undefined): Run[] {
  const runs: Run[] = [];
  for (const node of nodes ?? []) {
    if (node.type === "hardBreak") {
      runs.push({ text: "", lineBreak: true });
      continue;
    }
    if (node.type !== "text" || !node.text) continue;
    const marks = new Map((node.marks ?? []).map((m) => [m.type, m]));
    const href = marks.get("link")?.attrs?.href;
    runs.push({
      text: node.text,
      bold: marks.has("bold"),
      italic: marks.has("italic"),
      underline: marks.has("underline"),
      strike: marks.has("strike"),
      code: marks.has("code"),
      sub: marks.has("subscript"),
      sup: marks.has("superscript"),
      link: typeof href === "string" && href ? href : undefined,
    });
  }
  return runs;
}

export function alignOf(node: JSONContent): Align | undefined {
  const a = node.attrs?.textAlign;
  return a === "center" || a === "right" || a === "justify" ? a : undefined;
}

export function tableRows(node: JSONContent) {
  return (node.content ?? []).map((row) => ({
    header:
      (row.content ?? []).length > 0 &&
      (row.content ?? []).every((c) => c.type === "tableHeader"),
    cells: (row.content ?? []).map((cell): TableCell => {
      const widths = cell.attrs?.colwidth as number[] | null | undefined;
      return {
        paragraphs: (cell.content ?? []).map((p) => ({
          runs: runsFromInline(p.content),
          align: alignOf(p),
        })),
        colspan: Math.max(1, Number(cell.attrs?.colspan) || 1),
        rowspan: Math.max(1, Number(cell.attrs?.rowspan) || 1),
        width: widths?.length ? widths.reduce((x, y) => x + (y || 0), 0) : null,
      };
    }),
  }));
}

export function blockFromUnit(unit: Unit): Block | null {
  const { node } = unit;
  const runs = runsFromInline(node.content);
  const align = alignOf(node);
  switch (unit.kind) {
    case "heading":
      return unit.level <= 1
        ? { kind: "title", runs, align }
        : { kind: "heading", level: unit.level - 1, runs, align };
    case "listItem":
      return {
        kind: "listItem",
        ordered: unit.ordered,
        level: Math.min(unit.level, 2),
        listId: unit.listId,
        listStart: unit.listStart,
        listStyle: unit.listStyle,
        runs,
      };
    case "quote":
      return { kind: "quote", runs, align };
    case "code":
      return { kind: "code", text: unit.text };
    case "table":
      return { kind: "table", rows: tableRows(node) };
    case "image":
      return node.attrs?.src
        ? {
            kind: "image",
            src: String(node.attrs.src),
            alt: String(node.attrs.alt ?? ""),
            width: Number(node.attrs.width) || null,
            align: (node.attrs.align as ImageAlign) ?? "center",
          }
        : null;
    case "pageBreak":
      return { kind: "pageBreak" };
    case "rule":
      return { kind: "rule" };
    // Belongs to an uploaded file; only that file's own export can write it
    case "keptObject":
      return null;
    default:
      return { kind: "paragraph", runs, align };
  }
}

export function blocksFromTiptap(doc: JSONContent): Block[] {
  return unitsOf(doc)
    .map(blockFromUnit)
    .filter((b): b is Block => b !== null);
}

// ---------- Styles ----------

export type StyleIds = {
  normal: string | null;
  // Styles that set no font themselves (or through basedOn)
  fontless: Set<string>;
  title: string;
  heading1: string;
  heading2: string;
  heading3: string;
  list: string;
  quote: string;
  table: string;
};

type StyleKey = Exclude<keyof StyleIds, "normal" | "fontless">;

const STYLE_DEFS: Record<
  StyleKey,
  { name: string; id: string; type: "paragraph" | "table"; body: string }
> = {
  title: {
    name: "Title",
    id: "Title",
    type: "paragraph",
    body: `<w:qFormat/><w:pPr><w:keepNext/><w:spacing w:after="240"/><w:jc w:val="center"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr>`,
  },
  heading1: {
    name: "heading 1",
    id: "Heading1",
    type: "paragraph",
    body: `<w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr>`,
  },
  heading2: {
    name: "heading 2",
    id: "Heading2",
    type: "paragraph",
    body: `<w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/></w:rPr>`,
  },
  heading3: {
    name: "heading 3",
    id: "Heading3",
    type: "paragraph",
    body: `<w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="60"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:i/></w:rPr>`,
  },
  list: {
    name: "List Paragraph",
    id: "ListParagraph",
    type: "paragraph",
    body: `<w:qFormat/><w:pPr><w:ind w:left="720"/><w:contextualSpacing/></w:pPr>`,
  },
  quote: {
    name: "Quote",
    id: "Quote",
    type: "paragraph",
    body: `<w:qFormat/><w:pPr><w:ind w:left="720" w:right="720"/></w:pPr><w:rPr><w:i/></w:rPr>`,
  },
  table: {
    name: "Table Grid",
    id: "TableGrid",
    type: "table",
    body: `<w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr>`,
  },
};

// True when a style, or one it is based on, picks a font
function styleSetsFont(style: Element, styles: Element[]): boolean {
  let current: Element | undefined = style;
  for (let depth = 0; current && depth < 10; depth++) {
    const rPr = children(current, W, "rPr")[0];
    if (rPr && children(rPr, W, "rFonts").length) return true;
    const basedOn: Element | undefined = children(current, W, "basedOn")[0];
    const parentId: string | null = basedOn ? wAttr(basedOn, "val") : null;
    current = parentId
      ? styles.find((s) => wAttr(s, "styleId") === parentId)
      : undefined;
  }
  return false;
}

// Finds the template's own styles by name; adds plain ones only when the template lacks them
export function resolveStyles(pkg: Pkg, rels: DocumentRels): StyleIds {
  let target = rels.targetOf(REL_STYLES);
  if (!target) {
    target = "styles.xml";
    rels.add(REL_STYLES, target);
    ensureContentType(
      pkg,
      "Override",
      "/word/styles.xml",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml",
    );
  }
  const path = `word/${target.replace(/^\/?word\//, "")}`;
  const doc = parseXml(
    readPart(pkg, path) ??
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="${W}"></w:styles>`,
  );
  const root = doc.documentElement!;
  const styles = children(root, W, "style");

  const byName = new Map<string, Element>();
  for (const s of styles) {
    const name = children(s, W, "name")[0];
    const val = name ? wAttr(name, "val") : null;
    if (val) byName.set(`${wAttr(s, "type")}:${val.toLowerCase()}`, s);
  }
  const usedIds = new Set(styles.map((s) => wAttr(s, "styleId")));
  const normal =
    styles.find(
      (s) => wAttr(s, "type") === "paragraph" && wAttr(s, "default") === "1",
    ) ?? byName.get("paragraph:normal");
  const normalId = normal ? wAttr(normal, "styleId") : null;

  const ids = { normal: normalId, fontless: new Set<string>() } as StyleIds;
  let changed = false;
  for (const [key, def] of Object.entries(STYLE_DEFS) as Array<
    [StyleKey, (typeof STYLE_DEFS)["title"]]
  >) {
    const found = byName.get(`${def.type}:${def.name.toLowerCase()}`);
    if (found) {
      ids[key] = wAttr(found, "styleId") ?? def.id;
      if (!styleSetsFont(found, styles)) ids.fontless.add(ids[key]);
      continue;
    }
    let id = def.id;
    while (usedIds.has(id)) id = `SB${id}`;
    usedIds.add(id);
    const basedOn =
      def.type === "paragraph" && normalId
        ? `<w:basedOn w:val="${esc(normalId)}"/><w:next w:val="${esc(normalId)}"/>`
        : "";
    const frag = parseXml(
      `<w:style xmlns:w="${W}" w:type="${def.type}" w:styleId="${esc(id)}"><w:name w:val="${esc(def.name)}"/>${basedOn}${def.body}</w:style>`,
    );
    root.appendChild(doc.importNode(frag.documentElement!, true));
    ids[key] = id;
    ids.fontless.add(id);
    changed = true;
  }
  if (changed || !readPart(pkg, path)) writePart(pkg, path, serialize(doc));
  return ids;
}

// ---------- Numbering ----------

const LIST_FORMATS: Record<string, string> = {
  a: "lowerLetter",
  A: "upperLetter",
  i: "lowerRoman",
  I: "upperRoman",
};

export class Numbering {
  private doc: Document;
  private path: string;
  private bulletNumId: number | null = null;
  private decimalAbstract: number | null = null;
  private bulletAbstract: number | null = null;
  private nextAbstract: number;
  private nextNum: number;
  private numByList = new Map<number, number>();
  private pkg: Pkg;
  private rels: DocumentRels;
  // The numbering part is linked only when a list is written, so no dangling reference
  private needsLink: boolean;
  private used = false;

  constructor(pkg: Pkg, rels: DocumentRels) {
    this.pkg = pkg;
    this.rels = rels;
    const existing = rels.targetOf(REL_NUMBERING);
    this.needsLink = !existing;
    const target = existing ?? "numbering.xml";
    this.path = `word/${target.replace(/^\/?word\//, "")}`;
    this.doc = parseXml(
      readPart(pkg, this.path) ??
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="${W}"></w:numbering>`,
    );
    const root = this.doc.documentElement!;
    const maxOf = (local: string, attr: string) =>
      Math.max(
        0,
        ...children(root, W, local).map((e) => Number(wAttr(e, attr)) || 0),
      );
    this.nextAbstract = maxOf("abstractNum", "abstractNumId") + 1;
    this.nextNum = maxOf("num", "numId") + 1;
  }

  private addAbstract(ordered: boolean, level = 0, style = ""): number {
    const id = this.nextAbstract++;
    const formats = ordered
      ? [
          ["decimal", "%1."],
          ["lowerLetter", "%2."],
          ["lowerRoman", "%3."],
        ]
      : [
          ["bullet", "\u2022"],
          ["bullet", "\u25E6"],
          ["bullet", "\u25AA"],
        ];
    if (style) formats[level] = [LIST_FORMATS[style], `%${level + 1}.`];
    const levels = formats
      .map(
        ([fmt, text], lvl) =>
          `<w:lvl w:ilvl="${lvl}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (lvl + 1)}" w:hanging="360"/></w:pPr></w:lvl>`,
      )
      .join("");
    const frag = parseXml(
      `<w:abstractNum xmlns:w="${W}" w:abstractNumId="${id}"><w:multiLevelType w:val="hybridMultilevel"/>${levels}</w:abstractNum>`,
    );
    const root = this.doc.documentElement!;
    // abstractNum entries must come before num entries
    const firstNum = children(root, W, "num")[0] ?? null;
    root.insertBefore(
      this.doc.importNode(frag.documentElement!, true),
      firstNum,
    );
    return id;
  }

  private addNum(
    abstractId: number,
    restart: boolean,
    level = 0,
    start = 1,
  ): number {
    const id = this.nextNum++;
    const overrides = restart
      ? [0, 1, 2]
          .map(
            (lvl) =>
              `<w:lvlOverride w:ilvl="${lvl}"><w:startOverride w:val="${lvl === level ? start : 1}"/></w:lvlOverride>`,
          )
          .join("")
      : "";
    const frag = parseXml(
      `<w:num xmlns:w="${W}" w:numId="${id}"><w:abstractNumId w:val="${abstractId}"/>${overrides}</w:num>`,
    );
    this.doc.documentElement!.appendChild(
      this.doc.importNode(frag.documentElement!, true),
    );
    return id;
  }

  // Bullets share one list; every numbered list restarts at 1
  numIdFor(list: {
    ordered: boolean;
    listId: number;
    level?: number;
    listStart?: number;
    listStyle?: string;
  }): number {
    const { ordered, listId, level = 0, listStart = 1, listStyle = "" } = list;
    if (!ordered) {
      this.bulletAbstract ??= this.addAbstract(false);
      this.bulletNumId ??= this.addNum(this.bulletAbstract, false);
      return this.bulletNumId;
    }
    const existing = this.numByList.get(listId);
    if (existing) return existing;
    if (!listStyle) this.decimalAbstract ??= this.addAbstract(true);
    const abstract = listStyle
      ? this.addAbstract(true, level, listStyle)
      : this.decimalAbstract!;
    const id = this.addNum(abstract, true, level, listStart);
    this.used = true;
    this.numByList.set(listId, id);
    return id;
  }

  // The same list as `numId`, counting on from `start`
  restarted(numId: number, level: number, start: number): number {
    const num = children(this.doc.documentElement!, W, "num").find(
      (n) => Number(wAttr(n, "numId")) === numId,
    );
    const abstract = num && children(num, W, "abstractNumId")[0];
    if (!abstract) return numId;
    this.used = true;
    return this.addNum(Number(wAttr(abstract, "val")), true, level, start);
  }

  // Call before the document rels are written
  save() {
    if (this.bulletAbstract === null && !this.used) return;
    writePart(this.pkg, this.path, serialize(this.doc));
    if (this.needsLink) {
      this.rels.add(REL_NUMBERING, "numbering.xml");
      ensureContentType(
        this.pkg,
        "Override",
        "/word/numbering.xml",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml",
      );
    }
  }
}

// ---------- Images ----------

export function imageSize(
  bytes: Uint8Array,
  ext: string,
): [number, number] | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (ext === "png" && bytes.length > 24) {
    return [view.getUint32(16), view.getUint32(20)];
  }
  if (ext === "gif" && bytes.length > 10) {
    return [view.getUint16(6, true), view.getUint16(8, true)];
  }
  if (ext === "jpeg") {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) return null;
      const marker = bytes[i + 1];
      const len = view.getUint16(i + 2);
      // SOF0-SOF15 hold the frame size, except DHT, JPG and DAC markers
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        ![0xc4, 0xc8, 0xcc].includes(marker)
      ) {
        return [view.getUint16(i + 7), view.getUint16(i + 5)];
      }
      i += 2 + len;
    }
  }
  return null;
}

// Pictures pasted before uploads existed are stored inside the document
export function decodeDataUrl(src: string): ImageData | null {
  const m = src.match(/^data:image\/(png|jpe?g|gif);base64,(.+)$/i);
  if (!m) return null;
  const ext = /^jpe?g$/i.test(m[1])
    ? "jpeg"
    : (m[1].toLowerCase() as "png" | "gif");
  const bytes = new Uint8Array(Buffer.from(m[2], "base64"));
  const [width, height] = imageSize(bytes, ext) ?? [600, 400];
  return { bytes, ext, width, height };
}

// ---------- Writing blocks as WordprocessingML ----------

export type Ctx = {
  pkg: Pkg;
  rels: DocumentRels;
  styles: StyleIds;
  numbering: Numbering;
  contentWidthTwips: number;
  nextDocPrId: number;
  imageCount: number;
  images: ImageMap;
  // Pictures with text wrapped around them, waiting for the paragraph they sit in
  floating: string;
  // The next paragraph starts a new page
  breakBefore: boolean;
  // Paragraph style and run look of the {{content}} line, so body text matches it
  bodyStyleId: string | null;
  bodyRunProps: Element | null;
};

// Everything needed to write new content into a Word file
export function createWriter(params: {
  pkg: Pkg;
  document: Document;
  rels: DocumentRels;
  // Section whose page the content goes on
  sectPr: Element | null;
  images: ImageMap;
  bodyStyleId?: string | null;
  bodyRunProps?: Element | null;
}): Ctx {
  const { pkg, document, rels, sectPr } = params;
  const size = sectPr ? children(sectPr, W, "pgSz")[0] : undefined;
  const margin = sectPr ? children(sectPr, W, "pgMar")[0] : undefined;
  const cols = sectPr ? children(sectPr, W, "cols")[0] : undefined;
  const pageWidth = Number(size && wAttr(size, "w")) || 11906;
  const left = Number(margin && wAttr(margin, "left")) || 1440;
  const right = Number(margin && wAttr(margin, "right")) || 1440;
  const columns = Math.max(1, Number(cols && wAttr(cols, "num")) || 1);
  const gap = Number(cols && wAttr(cols, "space")) || 720;
  const text = pageWidth - left - right;
  declareNamespaces(document);
  return {
    pkg,
    rels,
    styles: resolveStyles(pkg, rels),
    numbering: new Numbering(pkg, rels),
    contentWidthTwips: Math.max(
      1440,
      Math.floor((text - gap * (columns - 1)) / columns),
    ),
    nextDocPrId:
      Math.max(
        0,
        ...all(document, WP, "docPr").map(
          (d) => Number(d.getAttribute("id")) || 0,
        ),
      ) + 1,
    imageCount: 0,
    images: params.images,
    floating: "",
    breakBefore: false,
    bodyStyleId: params.bodyStyleId ?? null,
    bodyRunProps: params.bodyRunProps ?? null,
  };
}

const RPR_ORDER = [
  "rStyle",
  "rFonts",
  "b",
  "bCs",
  "i",
  "iCs",
  "caps",
  "smallCaps",
  "strike",
  "dstrike",
  "outline",
  "shadow",
  "emboss",
  "imprint",
  "noProof",
  "snapToGrid",
  "vanish",
  "webHidden",
  "color",
  "spacing",
  "w",
  "kern",
  "position",
  "sz",
  "szCs",
  "highlight",
  "u",
  "effect",
  "bdr",
  "shd",
  "fitText",
  "vertAlign",
  "rtl",
  "cs",
  "em",
  "lang",
  "eastAsianLayout",
  "specVanish",
  "oMath",
];

function propParts(base: Element | null): Map<string, string> {
  const parts = new Map<string, string>();
  for (const node of Array.from(base?.childNodes ?? []) as Element[]) {
    if (node.nodeType === 1 && node.localName) {
      parts.set(node.localName, serialize(node));
    }
  }
  return parts;
}

function joinProps(parts: Map<string, string>): string {
  if (parts.size === 0) return "";
  const ordered = [
    ...RPR_ORDER.filter((k) => parts.has(k)).map((k) => parts.get(k)!),
    ...[...parts.entries()]
      .filter(([k]) => !RPR_ORDER.includes(k))
      .map(([, v]) => v),
  ];
  return `<w:rPr>${ordered.join("")}</w:rPr>`;
}

// Existing run properties with only the formatting that changed turned on or off
export function changedRunProps(
  base: Element | null,
  before: Partial<Run>,
  now: Partial<Run>,
): string {
  const parts = propParts(base);
  const toggle = (key: "bold" | "italic" | "strike", tags: string[]) => {
    if (!!before[key] === !!now[key]) return;
    for (const tag of tags) {
      parts.set(tag, now[key] ? `<w:${tag}/>` : `<w:${tag} w:val="0"/>`);
    }
  };
  toggle("bold", ["b", "bCs"]);
  toggle("italic", ["i", "iCs"]);
  toggle("strike", ["strike"]);
  if (!!before.link && !now.link) {
    if (/Hyperlink/i.test(parts.get("rStyle") ?? "")) parts.delete("rStyle");
    parts.delete("color");
    parts.delete("u");
  }
  if (!before.link && now.link) {
    parts.set("color", `<w:color w:val="0563C1"/>`);
    parts.set("u", `<w:u w:val="single"/>`);
  }
  if (!!before.underline !== !!now.underline && !now.link) {
    parts.set("u", `<w:u w:val="${now.underline ? "single" : "none"}"/>`);
  }
  if (!!before.sub !== !!now.sub || !!before.sup !== !!now.sup) {
    if (now.sub || now.sup) {
      const val = now.sub ? "subscript" : "superscript";
      parts.set("vertAlign", `<w:vertAlign w:val="${val}"/>`);
    } else parts.set("vertAlign", `<w:vertAlign w:val="baseline"/>`);
  }
  if (!before.code && now.code) {
    parts.set(
      "rFonts",
      `<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/>`,
    );
  } else if (before.code && !now.code) parts.delete("rFonts");
  return joinProps(parts);
}

export function runProps(run: Run, base: Element | null): string {
  const parts = propParts(base);
  if (run.bold) parts.set("b", "<w:b/>");
  if (run.italic) parts.set("i", "<w:i/>");
  if (run.underline) parts.set("u", `<w:u w:val="single"/>`);
  if (run.strike) parts.set("strike", "<w:strike/>");
  if (run.sub) parts.set("vertAlign", `<w:vertAlign w:val="subscript"/>`);
  if (run.sup) parts.set("vertAlign", `<w:vertAlign w:val="superscript"/>`);
  if (run.link) {
    parts.set("color", `<w:color w:val="0563C1"/>`);
    parts.set("u", `<w:u w:val="single"/>`);
  }
  if (run.code) {
    parts.set(
      "rFonts",
      `<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/>`,
    );
  }
  return joinProps(parts);
}

export function runXml(run: Run, base: Element | null): string {
  const rPr = runProps(run, base);
  if (run.lineBreak) return `<w:r>${rPr}<w:br/></w:r>`;
  // Tabs inside text become real Word tabs
  const body = run.text
    .split("\t")
    .map(
      (p, i) =>
        `${i > 0 ? "<w:tab/>" : ""}${p ? `<w:t xml:space="preserve">${esc(p)}</w:t>` : ""}`,
    )
    .join("");
  return `<w:r>${rPr}${body}</w:r>`;
}

export function linkXml(href: string, inner: string, rels: DocumentRels) {
  if (href.startsWith("#")) {
    return `<w:hyperlink w:anchor="${esc(href.slice(1))}">${inner}</w:hyperlink>`;
  }
  return `<w:hyperlink r:id="${rels.addExternal(REL_LINK, href)}">${inner}</w:hyperlink>`;
}

export function runsXml(
  runs: Run[],
  base: Element | null,
  rels: DocumentRels,
): string {
  let out = "";
  for (let i = 0; i < runs.length;) {
    const href = runs[i].link;
    let inner = "";
    const start = i;
    while (i < runs.length && runs[i].link === href) {
      inner += runXml(runs[i], base);
      i += 1;
    }
    out += href && i > start ? linkXml(href, inner, rels) : inner;
  }
  return out;
}

export function paragraphXml(opts: {
  ctx: Ctx;
  styleId?: string | null;
  numId?: number;
  level?: number;
  align?: Align;
  runs: Run[];
  base?: Element | null;
  spacing?: string;
  // A paragraph of the page itself, so it takes a waiting page break or wrapped picture
  inFlow?: boolean;
}): string {
  const pPr = [
    opts.styleId ? `<w:pStyle w:val="${esc(opts.styleId)}"/>` : "",
    opts.inFlow ? takeBreak(opts.ctx) : "",
    opts.numId !== undefined
      ? `<w:numPr><w:ilvl w:val="${opts.level ?? 0}"/><w:numId w:val="${opts.numId}"/></w:numPr>`
      : "",
    opts.spacing ?? "",
    opts.align
      ? `<w:jc w:val="${opts.align === "justify" ? "both" : opts.align}"/>`
      : "",
  ].join("");
  const lead = opts.inFlow ? takeFloating(opts.ctx) : "";
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ""}${lead}${runsXml(opts.runs, opts.base ?? null, opts.ctx.rels)}</w:p>`;
}

export function takeFloating(ctx: Ctx): string {
  const xml = ctx.floating;
  ctx.floating = "";
  return xml;
}

// A page break as a property of the paragraph after it. A paragraph of its own would leave
// an empty line at the top of the new page.
export function takeBreak(ctx: Ctx): string {
  const xml = ctx.breakBefore ? "<w:pageBreakBefore/>" : "";
  ctx.breakBefore = false;
  return xml;
}

const PX_TO_TWIPS = 15;

// Column widths in twips: the widths set in the editor, or equal ones
function columnWidths(
  rows: Array<{ cells: TableCell[] }>,
  cols: number,
  available: number,
): number[] {
  const first = rows.find(
    (r) =>
      r.cells.reduce((n, c) => n + c.colspan, 0) === cols &&
      r.cells.every((c) => c.width && c.colspan === 1),
  );
  if (!first) {
    return Array.from({ length: cols }, () => Math.floor(available / cols));
  }
  const px = first.cells.map((c) => c.width!);
  const total = px.reduce((x, y) => x + y, 0) * PX_TO_TWIPS;
  const scale = total > available ? available / total : 1;
  return px.map((w) => Math.floor(w * PX_TO_TWIPS * scale));
}

function tableXml(
  rows: Array<{ header: boolean; cells: TableCell[] }>,
  ctx: Ctx,
): string {
  // Lay cells out on a full grid; Word reports a file with uneven rows as damaged
  type Slot = { cell: TableCell; start: boolean } | null;
  const grid: Slot[][] = rows.map(() => []);
  rows.forEach((row, r) => {
    let c = 0;
    for (const cell of row.cells) {
      while (grid[r][c]) c += 1;
      for (let dr = 0; dr < cell.rowspan && r + dr < rows.length; dr++) {
        for (let dc = 0; dc < cell.colspan; dc++) {
          grid[r + dr][c + dc] = { cell, start: dr === 0 };
        }
      }
      c += cell.colspan;
    }
  });
  const cols = Math.max(1, ...grid.map((r) => r.length));
  const widths = columnWidths(rows, cols, ctx.contentWidthTwips);
  const border = (side: string) =>
    `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`;
  const total = widths.reduce((x, y) => x + y, 0);
  const tblPr = `<w:tblPr><w:tblStyle w:val="${esc(ctx.styles.table)}"/><w:tblW w:w="${total}" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(border).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>`;
  const spacing = `<w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:right="0" w:firstLine="0"/>`;
  const body = rows
    .map((row, r) => {
      let tcs = "";
      for (let c = 0; c < cols;) {
        const slot = grid[r][c] ?? null;
        const span = slot ? Math.min(slot.cell.colspan, cols - c) : 1;
        const width = widths.slice(c, c + span).reduce((x, y) => x + y, 0);
        const merge =
          slot && slot.cell.rowspan > 1
            ? slot.start
              ? `<w:vMerge w:val="restart"/>`
              : "<w:vMerge/>"
            : "";
        const paragraphs =
          slot?.start && slot.cell.paragraphs.length
            ? slot.cell.paragraphs
            : [{ runs: [] as Run[], align: undefined }];
        tcs += `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""}${merge}</w:tcPr>${paragraphs
          .map((p) =>
            paragraphXml({
              ctx,
              runs: row.header
                ? p.runs.map((x) => ({ ...x, bold: true }))
                : p.runs,
              align: p.align,
              base: ctx.bodyRunProps,
              spacing,
            }),
          )
          .join("")}</w:tc>`;
        c += span;
      }
      return `<w:tr><w:trPr><w:cantSplit/>${row.header ? "<w:tblHeader/>" : ""}</w:trPr>${tcs}</w:tr>`;
    })
    .join("");
  return `<w:tbl>${tblPr}<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${body}</w:tbl>`;
}

const EMU_PER_PX = 9525;
const EMU_PER_TWIP = 635;

function drawingXml(
  src: string,
  alt: string,
  widthPx: number | null,
  align: ImageAlign,
  ctx: Ctx,
): string | null {
  const data = ctx.images.get(src) ?? decodeDataUrl(src);
  if (!data) return null;
  ctx.imageCount += 1;
  let name = `studybot-image-${ctx.imageCount}.${data.ext}`;
  while (ctx.pkg[`word/media/${name}`]) {
    ctx.imageCount += 1;
    name = `studybot-image-${ctx.imageCount}.${data.ext}`;
  }
  ctx.pkg[`word/media/${name}`] = data.bytes;
  ensureContentType(ctx.pkg, "Default", data.ext, `image/${data.ext}`);
  const relId = ctx.rels.add(REL_IMAGE, `media/${name}`);

  const ratio = data.height / Math.max(1, data.width);
  const maxCx = ctx.contentWidthTwips * EMU_PER_TWIP;
  const cx = Math.round(Math.min((widthPx ?? data.width) * EMU_PER_PX, maxCx));
  const cy = Math.max(1, Math.round(cx * ratio));
  const id = ctx.nextDocPrId++;
  const graphic = `<wp:docPr id="${id}" name="Picture ${id}" descr="${esc(alt)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="${PIC}"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
  const extent = `<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>`;
  if (align === "wrap-left" || align === "wrap-right") {
    const side = align === "wrap-left" ? "left" : "right";
    const gap = 114300;
    return `<w:r><w:drawing><wp:anchor distT="45720" distB="45720" distL="${side === "left" ? 0 : gap}" distR="${side === "right" ? 0 : gap}" simplePos="0" relativeHeight="${251658240 + id}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="0"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:align>${side}</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV>${extent}<wp:wrapSquare wrapText="bothSides"/>${graphic}</wp:anchor></w:drawing></w:r>`;
  }
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">${extent}${graphic}</wp:inline></w:drawing></w:r>`;
}

export function imageXml(
  block: Extract<Block, { kind: "image" }>,
  ctx: Ctx,
): string {
  const { src, alt, width, align } = block;
  const drawing = drawingXml(src, alt, width, align, ctx);
  if (!drawing) {
    // A picture that can't be read is left as its description
    return alt
      ? paragraphXml({
          ctx,
          runs: [{ text: alt, italic: true }],
          align: "center",
        })
      : "";
  }
  if (align === "wrap-left" || align === "wrap-right") {
    ctx.floating += drawing;
    return "";
  }
  // Single spacing, or an exact line height from the template would crop the picture
  return `<w:p><w:pPr><w:keepNext/>${takeBreak(ctx)}<w:spacing w:before="120" w:after="120" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:right="0" w:firstLine="0"/><w:jc w:val="${align}"/></w:pPr>${drawing}</w:p>`;
}

// Headings keep the template's heading style. When that style picks no font,
// they borrow only the body font so the page doesn't mix two typefaces.
function headingBase(styleId: string, ctx: Ctx): Element | null {
  if (!ctx.styles.fontless.has(styleId) || !ctx.bodyRunProps) return null;
  const fonts = children(ctx.bodyRunProps, W, "rFonts")[0];
  if (!fonts) return null;
  const rPr = ctx.bodyRunProps.ownerDocument!.createElementNS(W, "w:rPr");
  rPr.appendChild(fonts.cloneNode(true));
  return rPr;
}

// How new text should look when it isn't the template's plain body text
export type BlockLook = { styleId?: string | null; base?: Element | null };

export function blockXml(block: Block, ctx: Ctx, look?: BlockLook): string {
  const styled = (styleId: string | null, base: Element | null) => ({
    ctx,
    inFlow: true,
    styleId: look?.styleId !== undefined ? look.styleId : styleId,
    base: look?.base !== undefined ? look.base : base,
  });
  switch (block.kind) {
    case "title":
      return paragraphXml({
        ...styled(ctx.styles.title, headingBase(ctx.styles.title, ctx)),
        runs: block.runs,
        align: block.align,
      });
    case "heading": {
      const level = block.level ?? 1;
      const styleId =
        level <= 1
          ? ctx.styles.heading1
          : level === 2
            ? ctx.styles.heading2
            : ctx.styles.heading3;
      return paragraphXml({
        ...styled(styleId, headingBase(styleId, ctx)),
        runs: block.runs,
        align: block.align,
      });
    }
    case "quote":
      return paragraphXml({
        ...styled(ctx.styles.quote, ctx.bodyRunProps),
        runs: block.runs,
        align: block.align,
      });
    case "listItem":
      return paragraphXml({
        ...styled(ctx.styles.list, ctx.bodyRunProps),
        numId: ctx.numbering.numIdFor(block),
        level: block.level,
        runs: block.runs,
      });
    case "code":
      return block.text
        .split("\n")
        .map((line) =>
          paragraphXml({
            ctx,
            runs: [{ text: line, code: true }],
            spacing: `<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/>`,
          }),
        )
        .join("");
    case "table":
      if (!block.rows.length) return "";
      // A table can't start a page by itself; a tiny paragraph before it does
      return (takeBreak(ctx) ? PAGE_BREAK : "") + tableXml(block.rows, ctx);
    case "image":
      return imageXml(block, ctx);
    case "pageBreak": {
      // Two breaks in a row leave an empty page
      const xml = ctx.breakBefore ? PAGE_BREAK : "";
      ctx.breakBefore = true;
      return xml;
    }
    case "rule":
      return `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="auto"/></w:pBdr></w:pPr></w:p>`;
    default:
      return paragraphXml({
        ...styled(ctx.bodyStyleId, ctx.bodyRunProps),
        runs: block.runs,
        align: block.align,
      });
  }
}

// A short gap after a table: Word joins two tables that touch, and a table can't end a page body
export const PAGE_BREAK = `<w:p><w:pPr><w:pageBreakBefore/><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>`;
export const TABLE_GAP = `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="160" w:lineRule="exact"/></w:pPr></w:p>`;

export function blocksXml(blocks: Block[], ctx: Ctx): string {
  let xml = "";
  blocks.forEach((block, i) => {
    xml += blockXml(block, ctx);
    if (block.kind !== "table") return;
    const next = blocks[i + 1];
    const blank =
      next?.kind === "paragraph" && next.runs.every((r) => !r.text.trim());
    if (!blank) xml += TABLE_GAP;
  });
  const left = takeFloating(ctx);
  if (left) xml += `<w:p>${left}</w:p>`;
  return xml + (takeBreak(ctx) ? PAGE_BREAK : "");
}
