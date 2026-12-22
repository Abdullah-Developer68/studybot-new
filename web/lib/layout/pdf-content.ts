import {
  type PDFContext,
  PDFDict,
  type PDFDocument,
  PDFName,
  PDFNumber,
  PDFArray,
  PDFRawStream,
  PDFStream,
  decodePDFRawStream,
} from "pdf-lib";
import type { PdfBox } from "./pdf-pages";

// Reads the drawing commands of a page. A strip cut from a page would otherwise still carry
// the page's whole text, out of sight but found by search, copy and paste, and checkers.

type Matrix = [number, number, number, number, number, number];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function times(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[1] * n[2],
    m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2],
    m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4],
    m[4] * n[1] + m[5] * n[3] + n[5],
  ];
}

const at = (m: Matrix, x: number, y: number): [number, number] => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
];

// A command that can be left out: text, or a picture. Positions are from the page's top left.
type Piece = {
  start: number;
  end: number;
  kind: "text" | "object";
  box: PdfBox;
  // Written in its place, so later text keeps its position
  instead: string;
};

export type PageContent = {
  bytes: Uint8Array;
  pieces: Piece[];
  resources: PDFDict;
};

type Token =
  | { type: "number"; value: number }
  | { type: "name"; value: string }
  | { type: "operator"; value: string }
  | { type: "other" };

const SPACE = new Set([0, 9, 10, 12, 13, 32]);
const DELIMITER = new Set([..."()<>[]{}/%"].map((c) => c.charCodeAt(0)));

class Reader {
  at = 0;
  start = 0;
  private bytes: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  next(): Token | null {
    const { bytes } = this;
    for (;;) {
      while (this.at < bytes.length && SPACE.has(bytes[this.at])) this.at += 1;
      if (bytes[this.at] !== 37) break;
      while (
        this.at < bytes.length &&
        bytes[this.at] !== 10 &&
        bytes[this.at] !== 13
      ) {
        this.at += 1;
      }
    }
    if (this.at >= bytes.length) return null;
    this.start = this.at;
    const c = String.fromCharCode(bytes[this.at]);
    if (c === "(") {
      let depth = 0;
      do {
        const b = bytes[this.at++];
        if (b === 92) this.at += 1;
        else if (b === 40) depth += 1;
        else if (b === 41) depth -= 1;
      } while (depth && this.at < bytes.length);
      return { type: "other" };
    }
    if (c === "<" && bytes[this.at + 1] !== 60) {
      while (this.at < bytes.length && bytes[this.at] !== 62) this.at += 1;
      this.at += 1;
      return { type: "other" };
    }
    if (c === "<" || c === ">") {
      this.at += 2;
      return { type: "other" };
    }
    if ("[]{})".includes(c)) {
      this.at += 1;
      return { type: "other" };
    }
    const from = this.at;
    this.at += 1;
    while (
      this.at < bytes.length &&
      !SPACE.has(bytes[this.at]) &&
      !DELIMITER.has(bytes[this.at])
    ) {
      this.at += 1;
    }
    const word = String.fromCharCode(...bytes.subarray(from, this.at));
    if (c === "/") return { type: "name", value: word.slice(1) };
    if (/^[+-]*[\d.]/.test(word))
      return { type: "number", value: parseFloat(word) || 0 };
    return { type: "operator", value: word };
  }

  // Jumps over the data of a picture written straight into the page
  skipImage() {
    const { bytes } = this;
    this.at += 1;
    while (this.at < bytes.length) {
      const ends =
        bytes[this.at] === 69 &&
        bytes[this.at + 1] === 73 &&
        SPACE.has(bytes[this.at - 1]) &&
        (this.at + 2 >= bytes.length || SPACE.has(bytes[this.at + 2]));
      this.at += ends ? 2 : 1;
      if (ends) return;
    }
  }
}

function contentBytes(page: ReturnType<PDFDocument["getPage"]>): Uint8Array {
  const contents = page.node.Contents();
  const streams: PDFStream[] = [];
  if (contents instanceof PDFArray) {
    for (let i = 0; i < contents.size(); i++) {
      const s = contents.lookup(i);
      if (s instanceof PDFStream) streams.push(s);
    }
  } else if (contents) {
    streams.push(contents);
  }
  const parts = streams.map((s) =>
    s instanceof PDFRawStream
      ? decodePDFRawStream(s).decode()
      : s.getContents(),
  );
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length + 1, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    out[offset + p.length] = 10;
    offset += p.length + 1;
  }
  return out;
}

// Corners an object is drawn in: a picture fills one unit square, a form has its own box
function objectCorners(
  resources: PDFDict,
  name: string,
): PdfBox & { matrix: Matrix } {
  const unit = { x0: 0, y0: 0, x1: 1, y1: 1, matrix: IDENTITY };
  const object = resources
    .lookupMaybe(PDFName.of("XObject"), PDFDict)
    ?.lookup(PDFName.of(name));
  if (!(object instanceof PDFStream)) return unit;
  if (object.dict.lookup(PDFName.of("Subtype")) !== PDFName.of("Form"))
    return unit;
  const numbers = (key: string) => {
    const list = object.dict.lookupMaybe(PDFName.of(key), PDFArray);
    return list
      ?.asArray()
      .map((_, i) => list.lookupMaybe(i, PDFNumber)?.asNumber() ?? 0);
  };
  const box = numbers("BBox");
  if (box?.length !== 4) return unit;
  const matrix = numbers("Matrix");
  return {
    x0: box[0],
    y0: box[1],
    x1: box[2],
    y1: box[3],
    matrix: matrix?.length === 6 ? (matrix as Matrix) : IDENTITY,
  };
}

export function readContent(
  page: ReturnType<PDFDocument["getPage"]>,
): PageContent {
  const bytes = contentBytes(page);
  const resources = page.node.Resources() ?? page.doc.context.obj({});
  const view = page.getCropBox();
  const top = view.y + view.height;
  const reader = new Reader(bytes);
  const pieces: Piece[] = [];
  const stack: Array<{ ctm: Matrix; leading: number }> = [];
  let ctm = IDENTITY;
  let line = IDENTITY;
  let leading = 0;
  let numbers: number[] = [];
  let name = "";
  let start = -1;

  const move = (x: number, y: number) => {
    line = times([1, 0, 0, 1, x, y], line);
  };
  const show = (instead: string) => {
    const [x, y] = at(times(line, ctm), 0, 0);
    pieces.push({
      start,
      end: reader.at,
      kind: "text",
      box: { x0: x - view.x, x1: x - view.x, y0: top - y, y1: top - y },
      instead,
    });
  };

  for (let token = reader.next(); token; token = reader.next()) {
    if (start < 0) start = reader.start;
    if (token.type === "number") numbers.push(token.value);
    if (token.type === "name") name = token.value;
    if (token.type !== "operator") continue;
    const n = numbers;
    switch (token.value) {
      case "true":
      case "false":
      case "null":
        continue;
      case "q":
        stack.push({ ctm, leading });
        break;
      case "Q":
        ({ ctm, leading } = stack.pop() ?? { ctm, leading });
        break;
      case "cm":
        if (n.length >= 6) ctm = times(n.slice(-6) as Matrix, ctm);
        break;
      case "BT":
        line = IDENTITY;
        break;
      case "Tm":
        if (n.length >= 6) line = n.slice(-6) as Matrix;
        break;
      case "TL":
        leading = n.at(-1) ?? 0;
        break;
      case "TD":
        leading = -(n.at(-1) ?? 0);
        move(n.at(-2) ?? 0, n.at(-1) ?? 0);
        break;
      case "Td":
        move(n.at(-2) ?? 0, n.at(-1) ?? 0);
        break;
      case "T*":
        move(0, -leading);
        break;
      case "Tj":
      case "TJ":
        show("");
        break;
      case "'":
        move(0, -leading);
        show(" T* ");
        break;
      case '"':
        move(0, -leading);
        show(` ${n[0] ?? 0} Tw ${n[1] ?? 0} Tc T* `);
        break;
      case "Do": {
        const { matrix, ...box } = objectCorners(resources, name);
        const m = times(matrix, ctm);
        const corners = [
          at(m, box.x0, box.y0),
          at(m, box.x1, box.y0),
          at(m, box.x0, box.y1),
          at(m, box.x1, box.y1),
        ];
        const xs = corners.map((c) => c[0] - view.x);
        const ys = corners.map((c) => top - c[1]);
        pieces.push({
          start,
          end: reader.at,
          kind: "object",
          box: {
            x0: Math.min(...xs),
            x1: Math.max(...xs),
            y0: Math.min(...ys),
            y1: Math.max(...ys),
          },
          instead: "",
        });
        break;
      }
      case "ID":
        reader.skipImage();
        break;
    }
    numbers = [];
    start = -1;
  }
  return { bytes, pieces, resources };
}

// The page's commands without the text and pictures outside `box` or inside `holes`.
// `lines` are the page's texts, which tell how far to the right a piece of text reaches.
export function contentWithin(
  content: PageContent,
  box: PdfBox,
  holes: PdfBox[],
  lines: Array<{ x: number; width: number; baseline: number }>,
): Uint8Array {
  const inside = (b: PdfBox, y: number) => y >= b.y0 && y < b.y1;
  // Text that starts left of an area but runs into it stays
  const reaches = (piece: Piece, b: PdfBox) =>
    lines.some(
      (l) =>
        Math.abs(l.baseline - piece.box.y0) < 1 &&
        l.x < b.x0 - 1 &&
        l.x >= piece.box.x0 - 1 &&
        l.x + l.width > b.x0 + 2,
    );
  const kept = (piece: Piece) => {
    const p = piece.box;
    if (piece.kind === "object") {
      return p.x1 > box.x0 && p.x0 < box.x1 && p.y1 > box.y0 && p.y0 < box.y1;
    }
    if (!inside(box, p.y0) || p.x0 >= box.x1) return false;
    if (p.x0 < box.x0 - 0.5 && !reaches(piece, box)) return false;
    return !holes.some(
      (h) => inside(h, p.y0) && p.x0 >= h.x0 - 0.5 && p.x0 < h.x1,
    );
  };
  const parts: Uint8Array[] = [];
  let from = 0;
  for (const piece of content.pieces) {
    if (kept(piece)) continue;
    parts.push(content.bytes.subarray(from, piece.start));
    parts.push(new TextEncoder().encode(piece.instead || " "));
    from = piece.end;
  }
  parts.push(content.bytes.subarray(from));
  return Buffer.concat(parts);
}

// Registers a piece of a page as an object that can be drawn on other pages
export function pieceObject(
  context: PDFContext,
  content: Uint8Array,
  resources: PDFDict,
  // In the page's own coordinates
  box: { left: number; bottom: number; right: number; top: number },
) {
  return context.register(
    context.flateStream(content, {
      Type: "XObject",
      Subtype: "Form",
      FormType: 1,
      BBox: [box.left, box.bottom, box.right, box.top],
      Matrix: [1, 0, 0, 1, -box.left, -box.bottom],
      Resources: resources,
    }),
  );
}
