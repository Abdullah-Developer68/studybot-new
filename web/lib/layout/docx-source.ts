import type { JSONContent } from "@tiptap/core";
import type { Document, Element, Node as XmlNode } from "@xmldom/xmldom";
import { unzipSync } from "fflate";
import { OfficeParser, type OfficeContentNode } from "officeparser";
import type { ImageAlign } from "@/lib/editor/document-schema";
import type {
  CellLook,
  DocumentLayout,
  PageBox,
  RunLook,
  TextLook,
  UnitLook,
} from "@/types/layout";
import { DocxLook } from "./docx-look";
import {
  type ListItem,
  alignRuns,
  buildLists,
  toMarkdownUnits,
} from "./import-json";
import {
  A,
  DocumentRels,
  GAP_STYLE,
  type Pkg,
  R,
  W,
  WP,
  all,
  children,
  parseXml,
  readPart,
  serialize,
  textOf,
  wAttr,
} from "./ooxml";
import type { Unit } from "./units";

// Reads an uploaded DOCX as editor content while remembering which part of the file every
// paragraph, table and picture came from. officeparser reads the text and its formatting;
// the file's own XML is only walked to link the two.

const MATH = "http://schemas.openxmlformats.org/officeDocument/2006/math";
const EMU_PER_PX = 9525;

// One character of a paragraph, or an object standing between characters
export type Token = {
  // Empty for objects that show no text, such as bookmarks and field codes
  text: string;
  run: Element | null;
  // Links and tracked insertions around the run, outermost first
  wrappers: Element[];
  // Set for objects; written back as they are
  node?: Element;
  drawing?: number;
  pageBreak?: boolean;
  // Content for the editor when it isn't plain text
  inline?: JSONContent[];
};

export type Drawing = {
  node: Element;
  // Key of the picture in the file; null for text boxes, charts and shapes
  imageKey: string | null;
  label: string;
  width: number | null;
  align: ImageAlign;
  floating: boolean;
};

type Role =
  | { type: "text" }
  | { type: "drawing"; index: number }
  | { type: "pageBreak" }
  | { type: "whole" };

export type SourceElement = {
  // Usually one node; a contents list made of several paragraphs has more
  nodes: Element[];
  kind: "paragraph" | "table" | "kept" | "silent";
  tokens: Token[];
  drawings: Drawing[];
  // Units this element shows in the editor
  units: number[];
  roles: Role[];
};

export type SourceCell = { tc: Element; paragraphs: Element[] };

export type DocxSource = {
  pkg: Pkg;
  document: Document;
  body: Element;
  rels: DocumentRels;
  // Splits a paragraph of this file into characters and objects
  read: (p: Element) => { tokens: Token[]; drawings: Drawing[] };
  look: DocxLook;
  elements: SourceElement[];
  units: Unit[];
  // For each unit, its element and what it is of that element
  owners: Array<{ element: number; role: Role } | null>;
  looks: UnitLook[];
  markdown: string;
  // Pictures in the file: key -> part path and crop
  images: Map<string, { path: string; crop: number[] | null }>;
};

const attrNumber = (el: Element | undefined, name: string) =>
  Number(el?.getAttribute(name)) || 0;

const elementChildren = (el: Element): Element[] =>
  (Array.from(el.childNodes) as XmlNode[]).filter(
    (n): n is Element => n.nodeType === 1,
  );

// ---------- Equations ----------

type InlineMark = { type: string };

// Writes an equation the way a person would type it, with real sub- and superscripts
export function mathInline(
  el: Element,
  marks: InlineMark[] = [],
): JSONContent[] {
  const part = (local: string) => children(el, MATH, local)[0];
  const inside = (node: Element | undefined, extra: InlineMark[] = marks) =>
    node ? elementChildren(node).flatMap((c) => mathInline(c, extra)) : [];
  const text = (value: string): JSONContent[] =>
    value
      ? [{ type: "text", text: value, ...(marks.length ? { marks } : {}) }]
      : [];
  const flat = (node: Element | undefined) =>
    inside(node)
      .map((n) => n.text ?? "")
      .join("");
  // Editor text is either raised or lowered, so an inner script replaces an outer one
  const sub = (node: Element | undefined) =>
    inside(node, [{ type: "subscript" }]);
  const sup = (node: Element | undefined) =>
    inside(node, [{ type: "superscript" }]);
  const group = (node: Element | undefined) => {
    const content = inside(node);
    return flat(node).length > 1
      ? [...text("("), ...content, ...text(")")]
      : content;
  };
  const chr = (name: string, fallback: string) => {
    const pr = elementChildren(el).find((c) => /Pr$/.test(c.localName ?? ""));
    const c = pr && children(pr, MATH, name)[0];
    return c ? (c.getAttributeNS(MATH, "val") ?? "") : fallback;
  };
  switch (el.localName) {
    case "r":
      return text(
        children(el, MATH, "t")
          .map((t) => t.textContent ?? "")
          .join(""),
      );
    case "sSup":
      return [...inside(part("e")), ...sup(part("sup"))];
    case "sSub":
      return [...inside(part("e")), ...sub(part("sub"))];
    case "sSubSup":
      return [...inside(part("e")), ...sub(part("sub")), ...sup(part("sup"))];
    case "f":
      return [...group(part("num")), ...text("/"), ...group(part("den"))];
    case "rad":
      return [...sup(part("deg")), ...text("\u221a"), ...group(part("e"))];
    case "nary":
      return [
        ...text(chr("chr", "\u222b")),
        ...sub(part("sub")),
        ...sup(part("sup")),
        ...inside(part("e")),
      ];
    case "d":
      return [
        ...text(chr("begChr", "(")),
        ...children(el, MATH, "e").flatMap((e, i) => [
          ...(i ? text(chr("sepChr", "|")) : []),
          ...inside(e),
        ]),
        ...text(chr("endChr", ")")),
      ];
    default:
      return /Pr$/.test(el.localName ?? "") ? [] : inside(el);
  }
}

const inlineString = (nodes: JSONContent[]) =>
  nodes.map((n) => n.text ?? "").join("");

// ---------- Paragraph -> tokens ----------

const SKIPPED = new Set(["pPr", "rPr", "proofErr", "lastRenderedPageBreak"]);
const WRAPPERS = new Set([
  "hyperlink",
  "ins",
  "smartTag",
  "moveTo",
  "fldSimple",
]);

class ParagraphReader {
  tokens: Token[] = [];
  drawings: Drawing[] = [];
  private p: Element;
  private rels: DocumentRels;
  private noteNumber: (el: Element) => string;

  constructor(
    p: Element,
    rels: DocumentRels,
    noteNumber: (el: Element) => string,
  ) {
    this.p = p;
    this.rels = rels;
    this.noteNumber = noteNumber;
    this.walk(p, []);
  }

  private object(
    node: Element,
    run: Element | null,
    wrappers: Element[],
    extra: Partial<Token> = {},
  ) {
    this.tokens.push({ text: "", run, wrappers, node, ...extra });
  }

  private walk(el: Element, wrappers: Element[]) {
    for (const node of elementChildren(el)) {
      const name = node.localName ?? "";
      if (SKIPPED.has(name)) continue;
      if (node.namespaceURI === MATH) {
        const inline = mathInline(node);
        this.object(node, null, wrappers, {
          text: inlineString(inline),
          inline,
        });
      } else if (name === "r") {
        this.run(node, wrappers);
      } else if (WRAPPERS.has(name)) {
        this.walk(node, [...wrappers, node]);
      } else if (name === "sdt") {
        const content = children(node, W, "sdtContent")[0];
        if (content) this.walk(content, wrappers);
      } else {
        this.object(node, null, wrappers);
      }
    }
  }

  private run(run: Element, wrappers: Element[]) {
    const push = (text: string) => {
      for (const ch of text) this.tokens.push({ text: ch, run, wrappers });
    };
    for (const node of elementChildren(run)) {
      const name = node.localName ?? "";
      if (SKIPPED.has(name)) continue;
      if (name === "t") push((node.textContent ?? "").replace(/\s/g, blank));
      else if (name === "tab" || name === "ptab") push("\t");
      else if (name === "cr") push("\n");
      else if (name === "noBreakHyphen") push("\u2011");
      else if (name === "br") {
        const type = wAttr(node, "type");
        if (type === "page") {
          this.object(node, run, wrappers, { pageBreak: true });
        } else if (type === "column") this.object(node, run, wrappers);
        else push("\n");
      } else if (name === "footnoteReference" || name === "endnoteReference") {
        const text = this.noteNumber(node);
        this.object(node, run, wrappers, {
          text,
          inline: [{ type: "text", text, marks: [{ type: "superscript" }] }],
        });
      } else if (name === "sym") {
        const code = Number.parseInt(wAttr(node, "char") ?? "", 16);
        const text = code ? symbolText(code) : "";
        this.object(node, run, wrappers, {
          text,
          inline: text ? [{ type: "text", text }] : undefined,
        });
      } else if (
        name === "drawing" ||
        name === "pict" ||
        name === "object" ||
        name === "AlternateContent"
      ) {
        this.drawings.push(this.readDrawing(node));
        this.object(node, run, wrappers, { drawing: this.drawings.length - 1 });
      } else {
        this.object(node, run, wrappers);
      }
    }
  }

  private readDrawing(node: Element): Drawing {
    const anchor = all(node, WP, "anchor")[0];
    const box = anchor ?? all(node, WP, "inline")[0];
    const width = attrNumber(box && children(box, WP, "extent")[0], "cx");
    const texts = all(node, W, "txbxContent")[0];
    const blips = all(node, A, "blip");
    const imagedata = Array.from(node.getElementsByTagName("*")).find(
      (e) => (e as Element).localName === "imagedata",
    ) as Element | undefined;
    const hasShapeText = !!texts && !!textOf(texts).trim();
    const rId =
      blips.length === 1
        ? blips[0].getAttributeNS(R, "embed")
        : !box && imagedata
          ? imagedata.getAttributeNS(R, "id")
          : null;
    const target = rId ? this.rels.byId(rId)?.getAttribute("Target") : null;
    const drawing: Drawing = {
      node,
      imageKey: null,
      label: "Shape",
      width: width ? Math.round(width / EMU_PER_PX) : null,
      align: this.alignment(),
      floating: !!anchor,
    };
    if (target && !hasShapeText) {
      const rect = all(node, A, "srcRect")[0];
      const crop = rect
        ? ["l", "t", "r", "b"].map((k) => attrNumber(rect, k) / 100_000)
        : [];
      const path = `word/${target.replace(/^\/?word\//, "")}`;
      drawing.imageKey = crop.some((c) => c > 0.0005)
        ? `${path}|${crop.map((c) => c.toFixed(4)).join(",")}`
        : path;
      if (anchor) drawing.align = this.floatSide(anchor);
      return drawing;
    }
    const graphic = all(node, A, "graphicData")[0]?.getAttribute("uri") ?? "";
    if (hasShapeText) {
      const text = textOf(texts).replace(/\s+/g, " ").trim();
      drawing.label = `Text box: ${text.slice(0, 80)}`;
    } else if (/chart/.test(graphic)) drawing.label = "Chart";
    else if (/diagram/.test(graphic)) drawing.label = "Diagram";
    else if (blips.length > 1) drawing.label = "Group of pictures";
    else if (node.localName === "object") drawing.label = "Embedded object";
    return drawing;
  }

  private alignment(): ImageAlign {
    const pPr = children(this.p, W, "pPr")[0];
    const jc = pPr && children(pPr, W, "jc")[0];
    const val = jc ? wAttr(jc, "val") : null;
    return val === "center"
      ? "center"
      : val === "right" || val === "end"
        ? "right"
        : "left";
  }

  private floatSide(anchor: Element): ImageAlign {
    const wraps = elementChildren(anchor).some((c) =>
      /^wrap(Square|Tight|Through)$/.test(c.localName ?? ""),
    );
    const h = children(anchor, WP, "positionH")[0];
    const align = h && children(h, WP, "align")[0]?.textContent;
    const offset =
      Number(h && children(h, WP, "posOffset")[0]?.textContent) || 0;
    // About the middle of a page: anything further right hangs on the right side
    const side =
      align === "right" || align === "outside" || offset > 2_400_000
        ? "right"
        : "left";
    if (wraps) return side === "right" ? "wrap-right" : "wrap-left";
    return align === "center" ? "center" : side;
  }
}

const blank = (ch: string) => (ch === "\u00a0" ? ch : ch === "\t" ? "\t" : " ");

function symbolText(code: number): string {
  if (code >= 0xe000 && code <= 0xf8ff) {
    const low = code & 0xff;
    // Checkboxes and ticks of the Wingdings font
    if (low === 0xa8 || low === 0x6f) return "\u2610";
    if (low === 0xfe || low === 0x52) return "\u2611";
    if (low === 0xfc) return "\u2713";
    return low >= 0x20 && low < 0x7f ? String.fromCharCode(low) : "\u2022";
  }
  return String.fromCharCode(code);
}

export const tokenText = (tokens: Token[]) =>
  tokens.map((t) => t.text).join("");

// ---------- officeparser nodes ----------

type TextFormat = {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  subscript?: boolean;
  superscript?: boolean;
  link?: string;
};

const bare = (xml: string) => xml.replace(/\sxmlns(:[\w.-]+)?="[^"]*"/g, "");

// Finds the parsed node of each XML paragraph. Both lists are in document order.
class ParsedNodes {
  private nodes: Array<{ raw: string; node: OfficeContentNode }> = [];
  private at = 0;

  constructor(content: OfficeContentNode[]) {
    const visit = (node: OfficeContentNode) => {
      const raw = node.rawContent;
      if (typeof raw === "string" && /^<w:p[\s>/]/.test(raw)) {
        this.nodes.push({ raw: bare(raw), node });
      }
      if (node.type !== "text") node.children?.forEach(visit);
    };
    content.forEach(visit);
  }

  find(serialized: string): OfficeContentNode | null {
    const raw = bare(serialized);
    const end = Math.min(this.nodes.length, this.at + 200);
    for (let i = this.at; i < end; i++) {
      if (this.nodes[i].raw === raw) {
        this.at = i + 1;
        return this.nodes[i].node;
      }
    }
    return null;
  }
}

// Formatting of every character officeparser read in a paragraph
function parsedFormats(node: OfficeContentNode | null) {
  const out: Array<{ ch: string; format: TextFormat }> = [];
  const visit = (n: OfficeContentNode) => {
    if (n.type === "break") {
      out.push({ ch: "\n", format: {} });
      return;
    }
    if (n.type === "text") {
      const meta = n.metadata as { link?: string } | undefined;
      const format = {
        ...(n.formatting ?? {}),
        link: meta?.link,
      } as TextFormat;
      for (const ch of n.text ?? "") out.push({ ch, format });
      return;
    }
    if (n.type !== "code" && n.type !== "image") n.children?.forEach(visit);
  };
  node?.children?.forEach(visit);
  return out;
}

// Editor content of a paragraph: officeparser's formatting on the file's own characters
function inlineContent(
  tokens: Token[],
  parsed: OfficeContentNode | null,
  isHeading: boolean,
): JSONContent[] {
  const formats = parsedFormats(parsed);
  let at = 0;
  const formatOf = (ch: string): TextFormat => {
    // Objects officeparser skips make the two texts drift; look a little ahead
    for (let i = at; i < Math.min(formats.length, at + 60); i++) {
      if (formats[i].ch === ch || (/\s/.test(ch) && /\s/.test(formats[i].ch))) {
        at = i + 1;
        return formats[i].format;
      }
    }
    return {};
  };
  const out: JSONContent[] = [];
  for (const token of tokens) {
    if (token.inline) {
      out.push(...token.inline);
      continue;
    }
    if (!token.text) continue;
    if (token.text === "\n") {
      formatOf("\n");
      out.push({ type: "hardBreak" });
      continue;
    }
    const f = formatOf(token.text);
    const { link } = f;
    const marks: Array<{ type: string; attrs?: Record<string, unknown> }> = [];
    if (link) marks.push({ type: "link", attrs: { href: link } });
    // Headings are bold anyway, and a link has its own underline
    if (f.bold && !isHeading) marks.push({ type: "bold" });
    if (f.italic) marks.push({ type: "italic" });
    if (f.underline && !link) marks.push({ type: "underline" });
    if (f.strikethrough) marks.push({ type: "strike" });
    if (f.subscript) marks.push({ type: "subscript" });
    if (f.superscript) marks.push({ type: "superscript" });
    const last = out.at(-1);
    if (
      last?.type === "text" &&
      JSON.stringify(last.marks ?? []) === JSON.stringify(marks)
    ) {
      last.text += token.text;
    } else {
      out.push({
        type: "text",
        text: token.text,
        ...(marks.length ? { marks } : {}),
      });
    }
  }
  return out;
}

// ---------- Body -> elements ----------

type Raw =
  | { type: "p" | "tbl"; nodes: Element[] }
  | { type: "kept"; nodes: Element[]; label: string }
  | { type: "silent"; nodes: Element[] };

function isContentsList(sdt: Element): boolean {
  const gallery = all(sdt, W, "docPartGallery")[0];
  return (
    !!gallery &&
    /table of contents|bibliograph/i.test(wAttr(gallery, "val") ?? "")
  );
}

// Fields such as a contents list can span many paragraphs
function fieldDepth(p: Element): number {
  let depth = 0;
  for (const c of all(p, W, "fldChar")) {
    const type = wAttr(c, "fldCharType");
    if (type === "begin") depth += 1;
    if (type === "end") depth -= 1;
  }
  return depth;
}

function rawElements(body: Element): Raw[] {
  const out: Raw[] = [];
  let field: { depth: number; nodes: Element[]; label: string } | null = null;
  const add = (el: Element) => {
    if (field) {
      field.nodes.push(el);
      field.depth += fieldDepth(el);
      if (field.depth <= 0) {
        out.push({ type: "kept", nodes: field.nodes, label: field.label });
        field = null;
      }
      return;
    }
    const name = el.localName;
    if (name === "p") {
      const depth = fieldDepth(el);
      if (depth > 0) {
        const code = all(el, W, "instrText")
          .map((t) => t.textContent ?? "")
          .join("");
        field = {
          depth,
          nodes: [el],
          label: /\bTOC\b/.test(code) ? "Table of contents" : "Generated list",
        };
        return;
      }
      out.push({ type: "p", nodes: [el] });
    } else if (name === "tbl") {
      out.push({ type: "tbl", nodes: [el] });
    } else if (name === "sdt") {
      if (isContentsList(el)) {
        const bib = /bibliograph/i.test(
          wAttr(all(el, W, "docPartGallery")[0], "val") ?? "",
        );
        // References are text the user edits; a contents list is made by Word
        if (!bib) {
          out.push({ type: "kept", nodes: [el], label: "Table of contents" });
          return;
        }
      }
      const content = children(el, W, "sdtContent")[0];
      if (content) elementChildren(content).forEach(add);
    } else if (name !== "sectPr") {
      out.push({ type: "silent", nodes: [el] });
    }
  };
  elementChildren(body).forEach(add);
  const open = field as { nodes: Element[]; label: string } | null;
  if (open) out.push({ type: "kept", nodes: open.nodes, label: open.label });
  return out;
}

// Paragraphs shown in a table cell, leaving out those inside text boxes
export function cellParagraphs(tc: Element): Element[] {
  const out: Element[] = [];
  const visit = (el: Element) => {
    for (const c of elementChildren(el)) {
      if (c.namespaceURI === W && c.localName === "p") out.push(c);
      else if (
        ["tbl", "tr", "tc", "sdt", "sdtContent"].includes(c.localName ?? "")
      ) {
        visit(c);
      }
    }
  };
  visit(tc);
  return out;
}

export function tableGrid(tbl: Element): SourceCell[][] {
  const rows: SourceCell[][] = [];
  const visitRow = (tr: Element) => {
    const cells: SourceCell[] = [];
    const visit = (el: Element) => {
      for (const c of elementChildren(el)) {
        if (c.localName === "tc") {
          cells.push({ tc: c, paragraphs: cellParagraphs(c) });
        } else if (c.localName === "sdt" || c.localName === "sdtContent")
          visit(c);
      }
    };
    visit(tr);
    rows.push(cells);
  };
  const visit = (el: Element) => {
    for (const c of elementChildren(el)) {
      if (c.localName === "tr") visitRow(c);
      else if (c.localName === "sdt" || c.localName === "sdtContent") visit(c);
    }
  };
  visit(tbl);
  return rows;
}

function cellProp(tc: Element, local: string): Element | undefined {
  const tcPr = children(tc, W, "tcPr")[0];
  return tcPr && children(tcPr, W, local)[0];
}

export const cellSpan = (tc: Element) => {
  const span = cellProp(tc, "gridSpan");
  return Math.max(1, Number(span && wAttr(span, "val")) || 1);
};

export const continuesMerge = (tc: Element) => {
  const merge = cellProp(tc, "vMerge");
  return !!merge && (wAttr(merge, "val") ?? "continue") !== "restart";
};

// ---------- Reading the file ----------

export function pageBox(sectPr: Element | undefined): PageBox {
  const size = sectPr && children(sectPr, W, "pgSz")[0];
  const margin = sectPr && children(sectPr, W, "pgMar")[0];
  const pt = (el: Element | undefined, name: string, fallback: number) => {
    const v = el ? Number(wAttr(el, name)) : Number.NaN;
    return Number.isFinite(v) && v !== 0 ? Math.abs(v) / 20 : fallback;
  };
  return {
    width: pt(size, "w", 595.3),
    height: pt(size, "h", 841.9),
    top: pt(margin, "top", 72),
    right: pt(margin, "right", 72),
    bottom: pt(margin, "bottom", 72),
    left: pt(margin, "left", 72),
  };
}

function runLooks(
  p: Element,
  tokens: Token[],
  look: DocxLook,
  base: TextLook,
): RunLook[] | undefined {
  const out: RunLook[] = [];
  const cache = new Map<Element | null, TextLook>();
  let at = 0;
  for (const token of tokens) {
    if (!token.text) continue;
    const from = at;
    at += token.text.length;
    if (!token.run) continue;
    let own = cache.get(token.run);
    if (!own) {
      own = look.textLook(p, token.run);
      cache.set(token.run, own);
    }
    const diff: TextLook = {};
    if (own.font !== base.font) diff.font = own.font;
    if (own.size !== base.size) diff.size = own.size;
    if (own.color !== base.color) diff.color = own.color ?? "inherit";
    if (own.highlight) diff.highlight = own.highlight;
    if (own.caps) diff.caps = true;
    if (!Object.values(diff).some((v) => v !== undefined)) continue;
    const last = out.at(-1);
    if (last && last.to === from && cache.get(token.run) === own) {
      const { from: _f, to: _t, ...rest } = last;
      if (JSON.stringify(rest) === JSON.stringify(diff)) {
        last.to = at;
        continue;
      }
    }
    out.push({ from, to: at, ...diff });
  }
  return out.length ? out : undefined;
}

// The look most of a paragraph's text has, so whole-paragraph formatting isn't "different"
function mainLook(p: Element, tokens: Token[], look: DocxLook): TextLook {
  const counts = new Map<Element, number>();
  for (const t of tokens) {
    if (t.run && t.text.trim()) counts.set(t.run, (counts.get(t.run) ?? 0) + 1);
  }
  const looks = new Map<string, { look: TextLook; count: number }>();
  for (const [run, count] of counts) {
    const l = look.textLook(p, run);
    const key = JSON.stringify([l.font, l.size, l.color, l.caps]);
    const seen = looks.get(key);
    if (seen) seen.count += count;
    else looks.set(key, { look: l, count });
  }
  const best = [...looks.values()].sort((a, b) => b.count - a.count)[0];
  return best?.look ?? look.textLook(p, children(p, W, "r")[0]);
}

const clean = <T extends object>(value: T): T =>
  Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined && v !== 0),
  ) as T;

export async function readDocxSource(
  bytes: Uint8Array,
  // Address of a picture in the document, by its key in the file
  imageAddress: (key: string) => string | null,
): Promise<DocxSource> {
  const ast = await OfficeParser.parseOffice(Buffer.from(bytes), {
    fileType: "docx",
    includeRawContent: true,
    extractAttachments: false,
    includeBreakNodes: true,
  });
  const pkg: Pkg = unzipSync(bytes);
  const xml = readPart(pkg, "word/document.xml");
  if (!xml) throw new Error("This Word file has no readable text");
  const document = parseXml(xml);
  const body = children(document.documentElement!, W, "body")[0];
  if (!body) throw new Error("This Word file has no readable text");

  const rels = new DocumentRels(readPart(pkg, "word/_rels/document.xml.rels"));
  const look = new DocxLook(pkg);
  const parsedNodes = new ParsedNodes(ast.content);
  const notes = new Map<string, number>();
  const noteNumber = (el: Element) => {
    const key = `${el.localName}:${wAttr(el, "id")}`;
    if (!notes.has(key)) notes.set(key, notes.size + 1);
    return String(notes.get(key));
  };

  const images: DocxSource["images"] = new Map();
  const elements: SourceElement[] = [];
  const content: JSONContent[] = [];
  // Editor nodes remember where they came from until units are numbered
  const origin = new Map<JSONContent, { element: number; role: Role }>();
  const originLook = new Map<JSONContent, UnitLook>();
  let listItems: ListItem[] = [];
  let refs = 0;

  const flushList = () => {
    content.push(...buildLists(listItems));
    listItems = [];
  };
  const put = (
    node: JSONContent,
    element: number,
    role: Role,
    unitLook: UnitLook,
  ) => {
    origin.set(node, { element, role });
    originLook.set(node, clean(unitLook));
  };

  const read = (p: Element) => {
    const { tokens, drawings } = new ParagraphReader(p, rels, noteNumber);
    return { tokens, drawings };
  };
  const paragraph = (p: Element) => ({
    parsed: parsedNodes.find(serialize(p)),
    ...read(p),
  });

  for (const raw of rawElements(body)) {
    const index = elements.length;
    const element: SourceElement = {
      nodes: raw.nodes,
      kind: "silent",
      tokens: [],
      drawings: [],
      units: [],
      roles: [],
    };
    elements.push(element);
    if (raw.type === "silent") continue;

    if (raw.type === "kept") {
      flushList();
      element.kind = "kept";
      raw.nodes.forEach((n) =>
        all(n, W, "p").forEach((p) => look.nextNumber(p)),
      );
      const node: JSONContent = {
        type: "keptObject",
        attrs: { ref: ++refs, label: raw.label },
      };
      put(node, index, { type: "whole" }, {});
      content.push(node);
      continue;
    }

    if (raw.type === "tbl") {
      flushList();
      element.kind = "table";
      const { node, unitLook } = readTable(raw.nodes[0], paragraph, look);
      put(node, index, { type: "whole" }, unitLook);
      content.push(node);
      continue;
    }

    // Paragraph
    const p = raw.nodes[0];
    const { parsed, tokens, drawings } = paragraph(p);
    const list = look.nextNumber(p);
    element.tokens = tokens;
    element.drawings = drawings;
    const visible = tokenText(tokens).trim() !== "";
    const breaks = tokens.filter((t) => t.pageBreak).length;
    const pPr = children(p, W, "pPr")[0];
    const endsSection = !!pPr && children(pPr, W, "sectPr").length > 0;
    const styleEl = pPr && children(pPr, W, "pStyle")[0];
    const isGap = !!styleEl && wAttr(styleEl, "val") === GAP_STYLE;
    if (!visible && !drawings.length && !breaks && (endsSection || isGap)) {
      continue;
    }
    element.kind = "paragraph";

    const base = look.paragraphLook(p);
    const main = mainLook(p, tokens, look);
    const unitLook: UnitLook = {
      ...base,
      ...clean(main),
      bold: main.bold,
      italic: main.italic,
    };

    const isEquation =
      visible &&
      tokens.every((t) => !t.text.trim() || t.node?.localName === "oMathPara");
    const blocks: JSONContent[] = [];
    const before: JSONContent[] = [];
    const after: JSONContent[] = [];
    const firstText = tokens.findIndex((t) => t.text.trim());
    tokens.forEach((t, i) => {
      const early = firstText < 0 || i < firstText;
      if (t.pageBreak) {
        const node: JSONContent = { type: "pageBreak" };
        put(node, index, { type: "pageBreak" }, {});
        (early ? before : after).push(node);
        return;
      }
      if (t.drawing === undefined) return;
      const d = drawings[t.drawing];
      const role: Role = { type: "drawing", index: t.drawing };
      const src = d.imageKey ? imageAddress(d.imageKey) : null;
      if (d.imageKey) {
        const [path, crop] = d.imageKey.split("|");
        images.set(d.imageKey, {
          path,
          crop: crop ? crop.split(",").map(Number) : null,
        });
      }
      const node: JSONContent = src
        ? {
            type: "image",
            attrs: {
              src,
              alt: null,
              title: null,
              width: d.width,
              align: d.align,
            },
          }
        : {
            type: "keptObject",
            attrs: { ref: ++refs, label: d.imageKey ? "Picture" : d.label },
          };
      put(node, index, role, visible ? {} : unitLook);
      (early || d.floating ? before : after).push(node);
    });

    if (isEquation) {
      const node: JSONContent = {
        type: "keptObject",
        attrs: {
          ref: ++refs,
          label: `Equation: ${tokenText(tokens).trim().slice(0, 120)}`,
        },
      };
      put(node, index, { type: "text" }, unitLook);
      blocks.push(...before, node, ...after);
    } else if (visible || (!before.length && !after.length)) {
      const level =
        parsed?.type === "heading"
          ? Math.min(
              3,
              Math.max(
                1,
                Number((parsed.metadata as { level?: number })?.level) || 1,
              ),
            )
          : 0;
      const inline = visible ? inlineContent(tokens, parsed, level > 0) : [];
      const align = unitLook.align;
      const attrs = align && align !== "left" ? { textAlign: align } : {};
      const node: JSONContent = level
        ? { type: "heading", attrs: { level, ...attrs }, content: inline }
        : { type: "paragraph", attrs, content: inline };
      if (list) unitLook.label = list.label;
      if (visible) {
        unitLook.runs = runLooks(p, tokens, look, main);
      }
      put(node, index, { type: "text" }, unitLook);
      if (list && !level && visible) {
        if (before.length) {
          flushList();
          content.push(...before);
        }
        // Alignment inside a list has no Markdown form; it stays in the file
        delete node.attrs;
        listItems.push({ info: list, content: node });
        if (after.length) {
          flushList();
          content.push(...after);
        }
        continue;
      }
      blocks.push(...before, node, ...after);
    } else {
      blocks.push(...before, ...after);
    }
    flushList();
    content.push(...blocks);
  }
  flushList();

  const { markdown, units, origins } = toMarkdownUnits(content);
  const owners: DocxSource["owners"] = [];
  const looks: UnitLook[] = [];
  units.forEach((unit, i) => {
    const node = origins[i];
    const owner = node ? (origin.get(node) ?? null) : null;
    const unitLook = (node && originLook.get(node)) ?? {};
    owners.push(owner);
    if (!owner) {
      looks.push(unitLook);
      return;
    }
    const element = elements[owner.element];
    element.units.push(i);
    element.roles.push(owner.role);
    looks.push(
      clean({
        ...unitLook,
        runs: alignRuns(unitLook.runs, tokenText(element.tokens), unit.text),
      }),
    );
  });

  return {
    pkg,
    document,
    body,
    rels,
    read,
    look,
    elements,
    units,
    owners,
    looks,
    markdown,
    images,
  };
}

function readTable(
  tbl: Element,
  paragraph: (p: Element) => {
    parsed: OfficeContentNode | null;
    tokens: Token[];
  },
  look: DocxLook,
): { node: JSONContent; unitLook: UnitLook } {
  const grid = tableGrid(tbl);
  const gridEl = children(tbl, W, "tblGrid")[0];
  const widths = gridEl
    ? children(gridEl, W, "gridCol").map((c) =>
        Math.round((Number(wAttr(c, "w")) || 0) / 15),
      )
    : [];
  const tblPr = children(tbl, W, "tblPr")[0];
  const styleEl = tblPr && children(tblPr, W, "tblStyle")[0];
  const style = styleEl ? (wAttr(styleEl, "val") ?? "") : "";
  const tblLook = tblPr && children(tblPr, W, "tblLook")[0];
  const firstRowStyled =
    !!style &&
    !/^(TableGrid|TableNormal|PlainTable\d*)$/i.test(style) &&
    (wAttr(tblLook ?? tbl, "firstRow") === "1" ||
      (Number.parseInt((tblLook && wAttr(tblLook, "val")) ?? "0", 16) & 0x20) >
        0);

  const { border, partsOf } = look.tableStyle(tblPr);
  const columns = Math.max(
    ...grid.map((row) => row.reduce((n, cell) => n + cellSpan(cell.tc), 0)),
    0,
  );
  const cells: CellLook[][] = [];
  const rows: JSONContent[] = [];
  let boldFirstRow = true;
  grid.forEach((row, r) => {
    const looks: CellLook[] = [];
    const content: JSONContent[] = [];
    let col = 0;
    for (const cell of row) {
      const span = cellSpan(cell.tc);
      const at = col;
      col += span;
      if (continuesMerge(cell.tc) && r > 0) {
        cell.paragraphs.forEach((p) => look.nextNumber(p));
        continue;
      }
      let rowspan = 1;
      while (r + rowspan < grid.length) {
        let c = 0;
        const below = grid[r + rowspan].find((x) => {
          const hit = c === at;
          c += cellSpan(x.tc);
          return hit;
        });
        if (!below || !continuesMerge(below.tc)) break;
        rowspan += 1;
      }
      look.readCell(partsOf(r, at, grid.length, columns));
      const fill =
        look.fillOf(children(cell.tc, W, "tcPr")[0]) ?? look.cellFill();
      let cellLook: CellLook = {};
      const paragraphs = cell.paragraphs.map((p, i) => {
        const { parsed, tokens } = paragraph(p);
        look.nextNumber(p);
        const inline = inlineContent(tokens, parsed, false);
        const align = look.paragraphLook(p).align;
        if (i === 0) {
          const { font, size, color } = mainLook(p, tokens, look);
          const { before, after, line, linePoints } = look.paragraphLook(p);
          // Bold words carry their own mark; this is for cells that are bold by style
          const { bold } = look.textLook(p);
          cellLook = {
            font,
            size,
            color,
            bold,
            before,
            after,
            line,
            linePoints,
          };
        }
        if (
          r === 0 &&
          inline.some(
            (n) => n.text?.trim() && !n.marks?.some((m) => m.type === "bold"),
          )
        ) {
          boldFirstRow = false;
        }
        return {
          type: "paragraph",
          ...(align && align !== "left" ? { attrs: { textAlign: align } } : {}),
          content: inline,
        } as JSONContent;
      });
      look.readCell([]);
      looks.push(clean({ ...cellLook, fill }));
      const own = widths.slice(at, at + span);
      content.push({
        type: "tableCell",
        attrs: {
          colspan: span,
          rowspan,
          colwidth: own.length === span && own.every((w) => w > 0) ? own : null,
        },
        content: paragraphs.length ? paragraphs : [{ type: "paragraph" }],
      });
    }
    cells.push(looks);
    rows.push({ type: "tableRow", content });
  });
  const headerRow =
    children(children(tbl, W, "tr")[0] ?? tbl, W, "trPr")[0] ?? null;
  const isHeader =
    rows.length > 1 &&
    (!!(headerRow && children(headerRow, W, "tblHeader").length) ||
      firstRowStyled ||
      boldFirstRow);
  const hasText = (rows[0]?.content ?? []).some((c) =>
    c.content?.some((p) => p.content?.length),
  );
  if (isHeader && hasText) {
    for (const cell of rows[0].content ?? []) {
      cell.type = "tableHeader";
      // Header cells are bold already
      for (const p of cell.content ?? []) {
        for (const n of p.content ?? []) {
          n.marks = n.marks?.filter((m) => m.type !== "bold");
        }
      }
    }
  }
  return {
    node: { type: "table", content: rows },
    unitLook: { cells, border },
  };
}

// Text of a header or footer line, with "1" for the page number
function runningText(p: Element): string {
  let field: "none" | "code" | "result" = "none";
  let out = "";
  for (const n of Array.from(p.getElementsByTagNameNS(W, "*"))) {
    if (n.localName === "fldChar") {
      const type = wAttr(n, "fldCharType");
      field =
        type === "begin" ? "code" : type === "separate" ? "result" : "none";
    }
    const isPage = (code: string | null) => /^\s*PAGE\b/i.test(code ?? "");
    if (n.localName === "instrText" && isPage(n.textContent)) out += "1";
    else if (n.localName === "fldSimple" && isPage(wAttr(n, "instr")))
      out += "1";
    else if (n.localName === "tab" && n.parentNode?.localName === "r")
      out += "\t";
    else if (n.localName === "t") {
      const parent = n.parentNode?.parentNode as Element | null;
      const isResult =
        parent?.localName === "fldSimple" && isPage(wAttr(parent, "instr"));
      if (!isResult && !(field === "result" && /1$/.test(out))) {
        out += (n.textContent ?? "").replace(/\t/g, " ");
      }
    }
  }
  return out;
}

// Text of the first header or footer that has any: its left, middle and right part, with tabs
// between them
function partText(pkg: Pkg, pattern: RegExp): string | undefined {
  for (const path of Object.keys(pkg)
    .filter((p) => pattern.test(p))
    .sort()) {
    const columns = ["", "", ""];
    for (const p of all(parseXml(readPart(pkg, path)!), W, "p")) {
      const text = runningText(p);
      if (!text.trim()) continue;
      const jc = all(p, W, "jc")[0];
      const align = jc ? wAttr(jc, "val") : null;
      const first =
        align === "center" ? 1 : align === "right" || align === "end" ? 2 : 0;
      text.split("\t").forEach((part, i) => {
        const column = Math.min(2, first + i);
        columns[column] = [columns[column], part.trim()]
          .filter(Boolean)
          .join(" \u00b7 ");
      });
    }
    const line = columns.map((c) => c.slice(0, 150)).join("\t");
    if (line.trim()) return line;
  }
  return undefined;
}

// What the editor needs to draw the document like the file
export function docxLayout(
  source: DocxSource,
  images: Record<string, string>,
): DocumentLayout {
  const { body, units, looks, pkg } = source;
  const sections = all(body, W, "sectPr");
  const counts = new Map<string, { look: UnitLook; count: number }>();
  units.forEach((u, i) => {
    if (u.kind !== "paragraph" || !u.text.trim()) return;
    const { font, size, color, line, linePoints, after } = looks[i];
    const look = clean({ font, size, color, line, linePoints, after });
    const key = JSON.stringify(look);
    const seen = counts.get(key);
    if (seen) seen.count += u.text.length;
    else counts.set(key, { look, count: u.text.length });
  });
  const main = [...counts.values()].sort((a, b) => b.count - a.count)[0];
  return {
    source: "docx",
    page: pageBox(sections[0]),
    body: main?.look ?? {},
    header: partText(pkg, /^word\/header\d*\.xml$/),
    footer: partText(pkg, /^word\/footer\d*\.xml$/),
    markdown: source.markdown,
    looks,
    images,
  };
}
