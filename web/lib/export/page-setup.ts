import type { AssignmentDoc } from "@/types/assignment";
import type { PageStyle, UnitLook } from "@/types/layout";
import type { TemplatePageSetup } from "@/types/template";

// Page setup of built-in templates and of documents without one. The editor and the exported
// file both read their sizes and spacing from here, so they show the same page.

export type ShellSetup = {
  paper: "A4" | "Letter";
  // Top, right, bottom, left in points
  margins: [number, number, number, number];
  font: string;
  fontSize: number;
  // Line height as a multiple of the font's own
  line: number;
  header: [string, string, string];
  footer: [string, string, string];
  // Extra space after body paragraphs, in points
  after: number;
  differentFirstPage?: boolean;
  startNumber?: number;
};

const UNITS: Record<string, number> = {
  cm: 72 / 2.54,
  mm: 72 / 25.4,
  in: 72,
  '"': 72,
  pt: 1,
};

// "2.54 cm" for every side, or "2 cm 3 cm" and "2 3 2 3 cm" as in CSS
export function parseMargins(text: string): ShellSetup["margins"] {
  const unit = text.match(/cm|mm|in|pt|"/i)?.[0].toLowerCase() ?? "cm";
  const sizes = (text.match(/\d+(?:[.,]\d+)?/g) ?? [])
    .map((n) => parseFloat(n.replace(",", ".")) * UNITS[unit])
    .map((n) => Math.min(144, Math.max(18, n)));
  const [a = 72, b = a, c = a, d = b] = sizes;
  return [a, b, c, d];
}

export function setupFromTemplate(setup: TemplatePageSetup): ShellSetup {
  const line = { Single: 1, "1.5": 1.5, Double: 2 }[setup.lineSpacing] ?? 1;
  return {
    paper: setup.paper === "Letter" ? "Letter" : "A4",
    margins: parseMargins(setup.margins ?? ""),
    font: setup.font || "Times New Roman",
    fontSize: setup.fontSize || 12,
    line,
    after: line > 1.2 ? 0 : 8,
    header: [setup.headerLeft ?? "", "", setup.headerRight ?? ""],
    footer: [setup.footerLeft ?? "", "", setup.footerRight ?? ""],
  };
}

export function setupFromDoc(
  doc: Pick<
    AssignmentDoc,
    "font" | "fontSize" | "lineSpacing" | "headerFooter"
  >,
): ShellSetup {
  const hf = doc.headerFooter;
  const line = { single: 1.15, "1.5": 1.5, double: 2 }[doc.lineSpacing] ?? 1.15;
  const footer: ShellSetup["footer"] = hf
    ? [hf.footerLeft, hf.footerCenter, hf.footerRight]
    : ["", "", ""];
  const header: ShellSetup["header"] = hf
    ? [hf.headerLeft, hf.headerCenter, hf.headerRight]
    : ["", "", ""];
  const numbered = [...header, ...footer].some((t) => hasNumber(t));
  if ((hf?.showPageNumbers ?? true) && !numbered) footer[2] ||= "{page}";
  return {
    paper: "A4",
    margins: [72, 72, 72, 72],
    font: doc.font || "Times New Roman",
    fontSize: doc.fontSize || 12,
    line,
    after: line > 1.2 ? 0 : 8,
    header,
    footer,
    differentFirstPage: hf?.differentFirstPage,
    startNumber: hf?.startNumber,
  };
}

// A lone "1", "Page 1" or "{page}" stands for the page number
export const PAGE_NUMBER = /\{page\}|(?<![\p{L}\p{N}.])1(?![\p{L}\p{N}.])/u;
const hasNumber = (text: string) => PAGE_NUMBER.test(text);

export function runningText(text: string, page: string): string {
  return text.replace(PAGE_NUMBER, page).replace(/\{pages\}/g, "");
}

// Sizes and gaps in points, by how much the lines are spaced
export function textLooks({ fontSize, line }: ShellSetup) {
  const airy = line > 1.2;
  return {
    title: { size: fontSize + 4, before: 0, after: airy ? 6 : 12 },
    heading1: {
      size: fontSize + 2,
      before: airy ? 6 : 14,
      after: airy ? 0 : 6,
    },
    heading2: {
      size: fontSize + 0.5,
      before: airy ? 4 : 12,
      after: airy ? 0 : 4,
    },
    heading3: { size: fontSize, before: airy ? 2 : 10, after: airy ? 0 : 4 },
  };
}

export const PAPER = {
  A4: { width: 11906 / 20, height: 16838 / 20 },
  Letter: { width: 612, height: 792 },
};

// The same page for the editor
export function styleOfSetup(setup: ShellSetup): PageStyle {
  // Word keeps margins in twentieths of a point
  const [top, right, bottom, left] = setup.margins.map(
    (m) => Math.round(m * 20) / 20,
  );
  const looks = textLooks(setup);
  const base: UnitLook = {
    font: setup.font,
    size: setup.fontSize,
    color: "#000000",
    align: "left",
    after: setup.after || undefined,
    line: setup.line,
  };
  const heading = (look: { size: number; before: number; after: number }) => ({
    ...base,
    size: look.size,
    before: look.before || undefined,
    after: look.after || undefined,
    bold: true,
  });
  const running = (parts: [string, string, string]) =>
    parts.some((t) => t.trim())
      ? parts.map((t) => runningText(t, "1")).join("\t")
      : undefined;
  return {
    page: { ...PAPER[setup.paper], top, right, bottom, left },
    looks: {
      paragraph: base,
      heading1: { ...heading(looks.title), align: "center" },
      heading2: heading(looks.heading1),
      heading3: heading(looks.heading2),
      listItem: { ...base, left: 36, firstLine: -18, tight: true },
      quote: { ...base, left: 36, right: 36, italic: true },
    },
    header: running(setup.header),
    footer: running(setup.footer),
  };
}
