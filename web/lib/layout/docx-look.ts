import type { Element } from "@xmldom/xmldom";
import type { TextLook, UnitLook } from "@/types/layout";
import {
  A,
  type Pkg,
  REL_NUMBERING,
  REL_STYLES,
  W,
  DocumentRels,
  all,
  children,
  parseXml,
  readPart,
  wAttr,
} from "./ooxml";

// Works out how a Word paragraph really looks: document defaults, then its styles,
// then its list level, then what is set on the paragraph or run itself.

type Attrs = Record<string, string>;
type Props = Map<string, Attrs>;

// These merge attribute by attribute; every other property replaces the earlier one
const MERGED = new Set(["spacing", "ind", "rFonts"]);

function readProps(el: Element | undefined, into: Props) {
  if (!el) return;
  for (const node of Array.from(el.childNodes) as Element[]) {
    if (node.nodeType !== 1 || !node.localName) continue;
    const attrs: Attrs = {};
    for (const a of Array.from(node.attributes)) {
      attrs[a.localName ?? a.name] = a.value;
    }
    const key = node.localName;
    const before = MERGED.has(key) ? { ...into.get(key) } : {};
    // A font by name takes the place of an inherited theme font
    if (key === "rFonts" && (attrs.ascii || attrs.hAnsi)) {
      delete before.asciiTheme;
      delete before.hAnsiTheme;
    }
    into.set(key, { ...before, ...attrs });
  }
}

const isOn = (props: Props, key: string) => {
  const p = props.get(key);
  return !!p && !/^(0|false|off|none)$/i.test(p.val ?? "1");
};

const twips = (value: string | undefined) => {
  const n = Number(value);
  return value !== undefined && Number.isFinite(n) ? n / 20 : undefined;
};

const HIGHLIGHTS: Record<string, string> = {
  yellow: "#ffff00",
  green: "#00ff00",
  cyan: "#00ffff",
  magenta: "#ff00ff",
  blue: "#0000ff",
  red: "#ff0000",
  darkBlue: "#000080",
  darkCyan: "#008080",
  darkGreen: "#008000",
  darkMagenta: "#800080",
  darkRed: "#800000",
  darkYellow: "#808000",
  darkGray: "#808080",
  lightGray: "#c0c0c0",
  black: "#000000",
};

function hexColor(value: string | undefined): string | undefined {
  return value && /^[0-9a-f]{6}$/i.test(value)
    ? `#${value.toLowerCase()}`
    : undefined;
}

type Level = {
  format: string;
  text: string;
  start: number;
  pPr: Element | undefined;
};

export type ListInfo = {
  numId: string;
  level: number;
  ordered: boolean;
  label: string;
  // Position in its list, from 1
  position: number;
  style?: string;
};

const LIST_STYLES: Record<string, string> = {
  lowerLetter: "a",
  upperLetter: "A",
  lowerRoman: "i",
  upperRoman: "I",
};

function roman(n: number): string {
  const table: Array<[number, string]> = [
    [1000, "m"],
    [900, "cm"],
    [500, "d"],
    [400, "cd"],
    [100, "c"],
    [90, "xc"],
    [50, "l"],
    [40, "xl"],
    [10, "x"],
    [9, "ix"],
    [5, "v"],
    [4, "iv"],
    [1, "i"],
  ];
  let out = "";
  for (const [value, text] of table) {
    while (n >= value) {
      out += text;
      n -= value;
    }
  }
  return out;
}

function letters(n: number): string {
  // Word repeats the letter after z: aa, bb, cc
  const letter = String.fromCharCode(97 + ((n - 1) % 26));
  return letter.repeat(Math.floor((n - 1) / 26) + 1);
}

function formatNumber(n: number, format: string): string {
  switch (format) {
    case "lowerLetter":
      return letters(n);
    case "upperLetter":
      return letters(n).toUpperCase();
    case "lowerRoman":
      return roman(n);
    case "upperRoman":
      return roman(n).toUpperCase();
    case "decimalZero":
      return String(n).padStart(2, "0");
    default:
      return String(n);
  }
}

// Bullets are often characters of a symbol font, which mean something else in normal fonts
function bulletText(text: string): string {
  const code = text.charCodeAt(0);
  if (!text || (code >= 0xe000 && code <= 0xf8ff)) {
    if (code === 0xf0a7) return "\u25aa";
    if (code === 0xf0d8) return "\u27a2";
    if (code === 0xf0fc) return "\u2713";
    return "\u2022";
  }
  return text === "o" ? "\u25e6" : text;
}

// Which special rows and columns of a table style are switched on for a table
type TableFlags = {
  firstRow: boolean;
  lastRow: boolean;
  firstColumn: boolean;
  lastColumn: boolean;
  noHBand: boolean;
  noVBand: boolean;
};

const FLAG_BITS: Record<keyof TableFlags, number> = {
  firstRow: 0x20,
  lastRow: 0x40,
  firstColumn: 0x80,
  lastColumn: 0x100,
  noHBand: 0x200,
  noVBand: 0x400,
};

function tableFlags(tblPr: Element | undefined): TableFlags {
  const el = tblPr && children(tblPr, W, "tblLook")[0];
  const bits = Number.parseInt((el && wAttr(el, "val")) ?? "0", 16) || 0;
  const flag = (key: keyof TableFlags) => {
    const own = el && wAttr(el, key);
    return own ? /^(1|true|on)$/i.test(own) : (bits & FLAG_BITS[key]) > 0;
  };
  return Object.fromEntries(
    Object.keys(FLAG_BITS).map((key) => [key, flag(key as keyof TableFlags)]),
  ) as TableFlags;
}

// Colour of a table's lines: "none" without lines, undefined when nothing is said about them
function lineColor(tblPr: Element | undefined): string | undefined {
  const borders = tblPr && children(tblPr, W, "tblBorders")[0];
  if (!borders) return undefined;
  const drawn = Array.from(
    borders.childNodes as unknown as Iterable<Element>,
  ).find(
    (b) => b.nodeType === 1 && !/^(nil|none)$/.test(wAttr(b, "val") ?? "none"),
  );
  if (!drawn) return "none";
  return hexColor(wAttr(drawn, "color") ?? undefined) ?? "#000000";
}

export type TableStyle = {
  border: string;
  // Style parts for a cell, weakest first
  partsOf: (
    row: number,
    column: number,
    rows: number,
    columns: number,
  ) => Element[];
};

export class DocxLook {
  private styles = new Map<string, Element>();
  private defaultParagraph: string | null = null;
  private defaults: { pPr?: Element; rPr?: Element } = {};
  private themeFonts: { major?: string; minor?: string } = {};
  private levels = new Map<string, Level[]>();
  private abstractOf = new Map<string, string>();
  private counters = new Map<string, number[]>();
  // Table style parts of the cell whose paragraphs are being read
  private cellParts: Element[] = [];

  constructor(pkg: Pkg) {
    const rels = new DocumentRels(
      readPart(pkg, "word/_rels/document.xml.rels"),
    );
    const part = (type: string, fallback: string) => {
      const target = rels.targetOf(type) ?? fallback;
      return readPart(pkg, `word/${target.replace(/^\/?word\//, "")}`);
    };
    const styles = part(REL_STYLES, "styles.xml");
    if (styles) {
      const root = parseXml(styles).documentElement!;
      const docDefaults = children(root, W, "docDefaults")[0];
      if (docDefaults) {
        const p = children(docDefaults, W, "pPrDefault")[0];
        const r = children(docDefaults, W, "rPrDefault")[0];
        this.defaults = {
          pPr: p && children(p, W, "pPr")[0],
          rPr: r && children(r, W, "rPr")[0],
        };
      }
      for (const style of children(root, W, "style")) {
        const id = wAttr(style, "styleId");
        if (!id) continue;
        this.styles.set(id, style);
        if (
          wAttr(style, "type") === "paragraph" &&
          wAttr(style, "default") === "1"
        ) {
          this.defaultParagraph = id;
        }
      }
    }
    const themePath = Object.keys(pkg).find((p) =>
      /^word\/theme\/theme\d*\.xml$/.test(p),
    );
    if (themePath) {
      const theme = parseXml(readPart(pkg, themePath)!);
      const latin = (local: string) => {
        const font = all(theme, A, local)[0];
        return font && all(font, A, "latin")[0]?.getAttribute("typeface");
      };
      this.themeFonts = {
        major: latin("majorFont") || undefined,
        minor: latin("minorFont") || undefined,
      };
    }
    const numbering = part(REL_NUMBERING, "numbering.xml");
    if (numbering) this.readNumbering(parseXml(numbering).documentElement!);
  }

  private readNumbering(root: Element) {
    const readLevel = (lvl: Element): Level => {
      const val = (local: string) => {
        const el = children(lvl, W, local)[0];
        return el ? wAttr(el, "val") : null;
      };
      return {
        format: val("numFmt") ?? "decimal",
        text: val("lvlText") ?? "",
        start: Number(val("start") ?? 1),
        pPr: children(lvl, W, "pPr")[0],
      };
    };
    const abstracts = new Map<string, Level[]>();
    const linked = new Map<string, string>();
    for (const abs of children(root, W, "abstractNum")) {
      const id = wAttr(abs, "abstractNumId")!;
      const levels: Level[] = [];
      for (const lvl of children(abs, W, "lvl")) {
        levels[Number(wAttr(lvl, "ilvl")) || 0] = readLevel(lvl);
      }
      abstracts.set(id, levels);
      const link = children(abs, W, "numStyleLink")[0];
      if (link) linked.set(id, wAttr(link, "val") ?? "");
    }
    const abstractIds = new Map<string, string>();
    for (const num of children(root, W, "num")) {
      const ref = children(num, W, "abstractNumId")[0];
      if (ref) abstractIds.set(wAttr(num, "numId")!, wAttr(ref, "val") ?? "");
    }
    for (const num of children(root, W, "num")) {
      const numId = wAttr(num, "numId")!;
      let abstractId = abstractIds.get(numId) ?? "";
      // A list style points to the list that really holds the levels
      const styleId = linked.get(abstractId);
      if (styleId && !abstracts.get(abstractId)?.length) {
        const style = this.styles.get(styleId);
        const ref = style && all(style, W, "numId")[0];
        abstractId =
          abstractIds.get((ref && wAttr(ref, "val")) ?? "") ?? abstractId;
      }
      const levels = [...(abstracts.get(abstractId) ?? [])];
      let restarts = false;
      for (const over of children(num, W, "lvlOverride")) {
        const i = Number(wAttr(over, "ilvl")) || 0;
        const lvl = children(over, W, "lvl")[0];
        const start = children(over, W, "startOverride")[0];
        if (lvl) levels[i] = readLevel(lvl);
        if (start && levels[i]) {
          levels[i] = { ...levels[i], start: Number(wAttr(start, "val")) || 1 };
          restarts = true;
        }
      }
      this.levels.set(numId, levels);
      // Lists sharing a definition keep counting together unless one restarts
      this.abstractOf.set(numId, restarts ? `num:${numId}` : abstractId);
    }
  }

  private chain(styleId: string | null): Element[] {
    const out: Element[] = [];
    let id = styleId;
    while (id && out.length < 15) {
      const style = this.styles.get(id);
      if (!style || out.includes(style)) break;
      out.unshift(style);
      const base = children(style, W, "basedOn")[0];
      id = base ? wAttr(base, "val") : null;
    }
    return out;
  }

  private styleIdOf(p: Element): string | null {
    const pPr = children(p, W, "pPr")[0];
    const style = pPr && children(pPr, W, "pStyle")[0];
    return (style && wAttr(style, "val")) ?? this.defaultParagraph;
  }

  // List membership from the paragraph itself or from its style
  private numberingRef(p: Element): { numId: string; level: number } | null {
    const read = (pPr: Element | undefined) => {
      const numPr = pPr && children(pPr, W, "numPr")[0];
      if (!numPr) return null;
      const id = children(numPr, W, "numId")[0];
      const lvl = children(numPr, W, "ilvl")[0];
      return {
        numId: id ? wAttr(id, "val") : null,
        level: lvl ? Number(wAttr(lvl, "val")) : null,
      };
    };
    let numId: string | null = null;
    let level: number | null = null;
    for (const style of this.chain(this.styleIdOf(p))) {
      const ref = read(children(style, W, "pPr")[0]);
      numId = ref?.numId ?? numId;
      level = ref?.level ?? level;
    }
    const own = read(children(p, W, "pPr")[0]);
    numId = own?.numId ?? numId;
    level = own?.level ?? level;
    return numId && numId !== "0" ? { numId, level: level ?? 0 } : null;
  }

  // Id of the Word list a paragraph is in
  listId(p: Element): string | null {
    return this.numberingRef(p)?.numId ?? null;
  }

  // Call once per paragraph in document order: it also counts
  nextNumber(p: Element): ListInfo | null {
    const ref = this.numberingRef(p);
    if (!ref) return null;
    const levels = this.levels.get(ref.numId);
    const level = levels?.[ref.level];
    if (!levels || !level) return null;
    if (level.format === "none" && !level.text) return null;
    const key = this.abstractOf.get(ref.numId) ?? ref.numId;
    const counts = this.counters.get(key) ?? [];
    counts[ref.level] = (counts[ref.level] ?? level.start - 1) + 1;
    counts.length = ref.level + 1;
    this.counters.set(key, counts);
    const ordered = level.format !== "bullet" && /%\d/.test(level.text);
    const label = ordered
      ? level.text.replace(/%(\d)/g, (_, d: string) => {
          const i = Number(d) - 1;
          return formatNumber(
            counts[i] ?? levels[i]?.start ?? 1,
            levels[i]?.format ?? "decimal",
          );
        })
      : bulletText(level.text);
    return {
      numId: ref.numId,
      level: ref.level,
      ordered,
      label,
      position: counts[ref.level],
      style: ordered ? LIST_STYLES[level.format] : undefined,
    };
  }

  readCell(parts: Element[]) {
    this.cellParts = parts;
  }

  fillOf(tcPr: Element | undefined): string | undefined {
    const shd = tcPr && children(tcPr, W, "shd")[0];
    return shd ? hexColor(wAttr(shd, "fill") ?? undefined) : undefined;
  }

  // What the table's style says about the cell being read
  cellFill(): string | undefined {
    return this.cellParts.reduce<string | undefined>(
      (fill, part) => this.fillOf(children(part, W, "tcPr")[0]) ?? fill,
      undefined,
    );
  }

  tableStyle(tblPr: Element | undefined): TableStyle {
    const ref = tblPr && children(tblPr, W, "tblStyle")[0];
    const chain = this.chain(ref ? wAttr(ref, "val") : null);
    const flags = tableFlags(tblPr);
    let border = "none";
    let rowBand = 1;
    let columnBand = 1;
    for (const style of chain) {
      const own = children(style, W, "tblPr")[0];
      border = lineColor(own) ?? border;
      const size = (name: string) => {
        const el = own && children(own, W, name)[0];
        return el ? Number(wAttr(el, "val")) || 1 : undefined;
      };
      rowBand = size("tblStyleRowBandSize") ?? rowBand;
      columnBand = size("tblStyleColBandSize") ?? columnBand;
    }
    const named = (type: string) =>
      chain.flatMap((style) =>
        children(style, W, "tblStylePr").filter(
          (part) => wAttr(part, "type") === type,
        ),
      );
    const partsOf: TableStyle["partsOf"] = (row, column, rows, columns) => {
      const isFirstRow = flags.firstRow && row === 0;
      const isLastRow = flags.lastRow && row === rows - 1;
      const isFirstColumn = flags.firstColumn && column === 0;
      const isLastColumn = flags.lastColumn && column === columns - 1;
      const band = (index: number, size: number) =>
        (Math.floor(index / size) % 2) + 1;
      const types = [
        !flags.noVBand &&
          !isFirstColumn &&
          !isLastColumn &&
          `band${band(column - Number(flags.firstColumn), columnBand)}Vert`,
        !flags.noHBand &&
          !isFirstRow &&
          !isLastRow &&
          `band${band(row - Number(flags.firstRow), rowBand)}Horz`,
        isLastColumn && "lastCol",
        isFirstColumn && "firstCol",
        isLastRow && "lastRow",
        isFirstRow && "firstRow",
      ];
      return [...chain, ...types.flatMap((type) => (type ? named(type) : []))];
    };
    return { border: lineColor(tblPr) ?? border, partsOf };
  }

  private paragraphProps(p: Element): Props {
    const props: Props = new Map();
    readProps(this.defaults.pPr, props);
    for (const part of this.cellParts)
      readProps(children(part, W, "pPr")[0], props);
    const own = children(p, W, "pPr")[0];
    const ref = this.numberingRef(p);
    const listPr = ref && this.levels.get(ref.numId)?.[ref.level]?.pPr;
    const direct = own && children(own, W, "numPr")[0];
    // A list set on the paragraph wins over its style; one set in the style does not
    if (listPr && !direct) readProps(listPr, props);
    for (const style of this.chain(this.styleIdOf(p))) {
      readProps(children(style, W, "pPr")[0], props);
    }
    if (listPr && direct) readProps(listPr, props);
    readProps(own, props);
    return props;
  }

  private font(props: Props): string | undefined {
    const f = props.get("rFonts");
    if (!f) return undefined;
    const theme = f.asciiTheme ?? f.hAnsiTheme;
    if (theme) {
      return /^major/.test(theme)
        ? this.themeFonts.major
        : this.themeFonts.minor;
    }
    return f.ascii ?? f.hAnsi;
  }

  private toTextLook(props: Props): TextLook {
    const size = Number(props.get("sz")?.val);
    const shade = hexColor(props.get("shd")?.fill);
    const highlight = props.get("highlight")?.val;
    return {
      font: this.font(props),
      size: size ? size / 2 : undefined,
      color: hexColor(props.get("color")?.val),
      highlight: (highlight && HIGHLIGHTS[highlight]) || shade,
      bold: isOn(props, "b") || undefined,
      italic: isOn(props, "i") || undefined,
      caps: isOn(props, "caps") || undefined,
    };
  }

  // Look of text in a paragraph, or of one of its runs
  textLook(p: Element, run?: Element | null): TextLook {
    const props: Props = new Map();
    readProps(this.defaults.rPr, props);
    for (const part of this.cellParts)
      readProps(children(part, W, "rPr")[0], props);
    for (const style of this.chain(this.styleIdOf(p))) {
      readProps(children(style, W, "rPr")[0], props);
    }
    const rPr = run && children(run, W, "rPr")[0];
    if (rPr) {
      const rStyle = children(rPr, W, "rStyle")[0];
      for (const style of this.chain(rStyle ? wAttr(rStyle, "val") : null)) {
        readProps(children(style, W, "rPr")[0], props);
      }
      readProps(rPr, props);
    }
    return this.toTextLook(props);
  }

  // Word can leave out the gap between paragraphs of the same style, as in lists
  private joins(
    p: Element,
    props: Props,
    side: "nextSibling" | "previousSibling",
  ): boolean {
    if (!isOn(props, "contextualSpacing")) return false;
    let other = p[side] as Element | null;
    while (other && other.nodeType !== 1) other = other[side] as Element | null;
    return (
      other?.localName === "p" && this.styleIdOf(other) === this.styleIdOf(p)
    );
  }

  paragraphLook(p: Element): UnitLook {
    const props = this.paragraphProps(p);
    const spacing = props.get("spacing") ?? {};
    const ind = props.get("ind") ?? {};
    const jc = props.get("jc")?.val;
    const line = Number(spacing.line);
    const fixed =
      spacing.lineRule === "exact" || spacing.lineRule === "atLeast";
    const hanging = twips(ind.hanging);
    return {
      ...this.textLook(p),
      align:
        jc === "both" || jc === "distribute"
          ? "justify"
          : jc === "center"
            ? "center"
            : jc === "right" || jc === "end"
              ? "right"
              : "left",
      before: this.joins(p, props, "previousSibling")
        ? 0
        : (twips(spacing.before) ?? 0),
      after: this.joins(p, props, "nextSibling")
        ? 0
        : (twips(spacing.after) ?? 0),
      tight: isOn(props, "contextualSpacing") || undefined,
      line: line && !fixed ? line / 240 : undefined,
      linePoints: line && fixed ? line / 20 : undefined,
      left: twips(ind.left ?? ind.start) || undefined,
      right: twips(ind.right ?? ind.end) || undefined,
      firstLine: hanging ? -hanging : twips(ind.firstLine) || undefined,
      fill: hexColor(props.get("shd")?.fill),
      pageBreak: isOn(props, "pageBreakBefore") || undefined,
    };
  }
}
