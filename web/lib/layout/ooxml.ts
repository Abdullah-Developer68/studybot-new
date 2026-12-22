import {
  DOMParser,
  XMLSerializer,
  type Document,
  type Element,
} from "@xmldom/xmldom";
import { strFromU8, strToU8 } from "fflate";

export const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
export const R =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
export const WP =
  "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
export const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
export const PIC = "http://schemas.openxmlformats.org/drawingml/2006/picture";
const PKG_RELS = "http://schemas.openxmlformats.org/package/2006/relationships";
export const REL_NUMBERING = `${R}/numbering`;
export const REL_STYLES = `${R}/styles`;
export const REL_IMAGE = `${R}/image`;
export const REL_LINK = `${R}/hyperlink`;

// Style of empty lines that only make room, such as the gap above a table.
// The editor doesn't show them.
export const GAP_STYLE = "LayoutGap";

// ---------- Small XML helpers ----------

export function esc(text: string): string {
  return (
    text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      // Characters XML 1.0 forbids would corrupt the file
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
  );
}

export function parseXml(xml: string): Document {
  return new DOMParser().parseFromString(xml, "application/xml");
}

export function children(
  el: Element | Document,
  ns: string,
  local: string,
): Element[] {
  const out: Element[] = [];
  const nodes = el.childNodes;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i] as Element;
    if (n.nodeType === 1 && n.namespaceURI === ns && n.localName === local) {
      out.push(n);
    }
  }
  return out;
}

export function all(
  el: Element | Document,
  ns: string,
  local: string,
): Element[] {
  return Array.from(el.getElementsByTagNameNS(ns, local)) as Element[];
}

export function wAttr(el: Element, name: string): string | null {
  return el.getAttributeNS(W, name) || el.getAttribute(`w:${name}`) || null;
}

export function textOf(el: Element): string {
  return all(el, W, "t")
    .map((t) => t.textContent ?? "")
    .join("");
}

// ---------- Package (zip) helpers ----------

export type Pkg = Record<string, Uint8Array>;

export function readPart(pkg: Pkg, path: string): string | null {
  return pkg[path] ? strFromU8(pkg[path]) : null;
}

export function writePart(pkg: Pkg, path: string, xml: string) {
  pkg[path] = strToU8(xml);
}

export const serialize = (node: Document | Element) =>
  new XMLSerializer().serializeToString(node);

// Parses markup that uses the usual Word prefixes and brings it into another document
export function fragment(xml: string, document: Document): Element[] {
  const root = parseXml(
    `<w:frag xmlns:w="${W}" xmlns:r="${R}" xmlns:wp="${WP}" xmlns:a="${A}" xmlns:pic="${PIC}">${xml}</w:frag>`,
  ).documentElement!;
  return Array.from(root.childNodes).map(
    (n) => document.importNode(n, true) as Element,
  );
}

// Order the schema wants inside a paragraph's properties
const PPR_ORDER = [
  "pStyle",
  "keepNext",
  "keepLines",
  "pageBreakBefore",
  "framePr",
  "widowControl",
  "numPr",
  "suppressLineNumbers",
  "pBdr",
  "shd",
  "tabs",
  "suppressAutoHyphens",
  "kinsoku",
  "wordWrap",
  "overflowPunct",
  "topLinePunct",
  "autoSpaceDE",
  "autoSpaceDN",
  "bidi",
  "adjustRightInd",
  "snapToGrid",
  "spacing",
  "ind",
  "contextualSpacing",
  "mirrorIndents",
  "suppressOverlap",
  "jc",
  "textDirection",
  "textAlignment",
  "textboxTightWrap",
  "outlineLvl",
  "divId",
  "cnfStyle",
  "rPr",
  "sectPr",
  "pPrChange",
];

// Sets one paragraph property (null removes it), keeping the schema order
export function setParagraphProp(
  p: Element,
  local: string,
  xml: string | null,
) {
  const document = p.ownerDocument!;
  let pPr = children(p, W, "pPr")[0];
  if (!pPr) {
    if (xml === null) return;
    pPr = document.createElementNS(W, "w:pPr");
    p.insertBefore(pPr, p.firstChild);
  }
  for (const old of children(pPr, W, local)) pPr.removeChild(old);
  if (xml === null) return;
  const place = PPR_ORDER.indexOf(local);
  const next = (Array.from(pPr.childNodes) as Element[]).find(
    (n) => n.nodeType === 1 && PPR_ORDER.indexOf(n.localName ?? "") > place,
  );
  pPr.insertBefore(fragment(xml, document)[0], next ?? null);
}

// The namespaces inserted markup relies on, declared on the document element
export function declareNamespaces(document: Document) {
  const root = document.documentElement!;
  for (const [prefix, ns] of [
    ["w", W],
    ["r", R],
    ["wp", WP],
    ["a", A],
    ["pic", PIC],
  ]) {
    if (!root.getAttribute(`xmlns:${prefix}`))
      root.setAttribute(`xmlns:${prefix}`, ns);
  }
}

export class DocumentRels {
  doc: Document;
  constructor(xml: string | null) {
    this.doc = parseXml(
      xml ??
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${PKG_RELS}"></Relationships>`,
    );
  }
  private rels() {
    return all(this.doc, PKG_RELS, "Relationship");
  }
  targetOf(type: string): string | null {
    const rel = this.rels().find((r) => r.getAttribute("Type") === type);
    return rel?.getAttribute("Target") ?? null;
  }
  // Web addresses live outside the file, which Word needs to be told
  addExternal(type: string, target: string): string {
    const id = this.add(type, target);
    this.byId(id)?.setAttribute("TargetMode", "External");
    return id;
  }
  byId(id: string): Element | null {
    return this.rels().find((r) => r.getAttribute("Id") === id) ?? null;
  }
  add(type: string, target: string): string {
    const used = new Set(this.rels().map((r) => r.getAttribute("Id")));
    let n = used.size + 1;
    while (used.has(`rId${n}`)) n += 1;
    const id = `rId${n}`;
    const rel = this.doc.createElementNS(PKG_RELS, "Relationship");
    rel.setAttribute("Id", id);
    rel.setAttribute("Type", type);
    rel.setAttribute("Target", target);
    this.doc.documentElement!.appendChild(rel);
    return id;
  }
}

export function ensureContentType(
  pkg: Pkg,
  kind: "Default" | "Override",
  key: string,
  contentType: string,
) {
  const xml = readPart(pkg, "[Content_Types].xml");
  if (!xml) return;
  const doc = parseXml(xml);
  const attr = kind === "Default" ? "Extension" : "PartName";
  const exists = Array.from(doc.documentElement!.childNodes).some(
    (n) =>
      (n as Element).nodeType === 1 &&
      (n as Element).localName === kind &&
      (n as Element).getAttribute(attr)?.toLowerCase() === key.toLowerCase(),
  );
  if (exists) return;
  const el = doc.createElementNS(
    "http://schemas.openxmlformats.org/package/2006/content-types",
    kind,
  );
  el.setAttribute(attr, key);
  el.setAttribute("ContentType", contentType);
  doc.documentElement!.appendChild(el);
  writePart(pkg, "[Content_Types].xml", serialize(doc));
}

// Page setup that applies to a body element: the next section break after it, or the last one
export function sectionOf(el: Element, last: Element | null): Element | null {
  let node: Element | null = el;
  while (node && node.parentNode?.localName !== "body") {
    node = node.parentNode as Element | null;
  }
  for (; node; node = node.nextSibling as Element | null) {
    if (node.nodeType !== 1 || node.localName !== "p") continue;
    const pPr = children(node, W, "pPr")[0];
    const sect = pPr && children(pPr, W, "sectPr")[0];
    if (sect) return sect;
  }
  return last;
}
