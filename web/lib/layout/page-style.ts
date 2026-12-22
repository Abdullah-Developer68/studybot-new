import { markdownToJson } from "@/lib/editor/markdown-doc";
import type {
  DocumentLayout,
  PageStyle,
  StyledKind,
  UnitLook,
} from "@/types/layout";
import { type Unit, unitsOf } from "./units";

export function styledKind(unit: Unit): StyledKind | null {
  if (unit.kind === "heading") {
    return (["heading1", "heading2", "heading3"] as const)[
      Math.min(unit.level, 3) - 1
    ];
  }
  return unit.kind === "paragraph" ||
    unit.kind === "listItem" ||
    unit.kind === "quote"
    ? unit.kind
    : null;
}

// The part of a look that belongs to the kind of text, not to one paragraph
function shared(look: UnitLook): UnitLook {
  const {
    runs: _runs,
    pageBreak: _break,
    label: _label,
    cells: _cells,
    ...rest
  } = look;
  return rest;
}

const scaled = (look: UnitLook, size: number, bold: boolean): UnitLook => ({
  ...look,
  size: Math.round((look.size ?? 11) * size * 2) / 2,
  bold: bold || undefined,
  before: 10,
  after: look.after ?? 6,
  linePoints: undefined,
  line: look.linePoints ? 1.15 : look.line,
  align: "left",
  firstLine: undefined,
});

// The look most text of each kind has in an uploaded file
export function styleOfLayout(layout: DocumentLayout): PageStyle {
  const units = unitsOf(markdownToJson(layout.markdown));
  const tally = new Map<
    StyledKind,
    Map<string, { look: UnitLook; count: number }>
  >();
  units.forEach((unit, i) => {
    const kind = styledKind(unit);
    if (!kind || !unit.text.trim() || !layout.looks[i]) return;
    const look = shared(layout.looks[i]);
    const key = JSON.stringify([
      look.font,
      look.size,
      look.color,
      look.bold,
      look.align,
    ]);
    const seen = tally.get(kind) ?? new Map();
    tally.set(kind, seen);
    const entry = seen.get(key);
    if (entry) entry.count += unit.text.length;
    else seen.set(key, { look, count: unit.text.length });
  });
  const most = (kind: StyledKind) =>
    [...(tally.get(kind)?.values() ?? [])].sort((a, b) => b.count - a.count)[0]
      ?.look;
  const paragraph = most("paragraph") ?? layout.body;
  const heading1 = most("heading1") ?? scaled(paragraph, 1.5, true);
  const heading2 = most("heading2") ?? scaled(paragraph, 1.2, true);
  return {
    page: layout.page,
    looks: {
      paragraph,
      heading1,
      heading2,
      heading3: most("heading3") ?? scaled(paragraph, 1.05, true),
      listItem: most("listItem") ?? {
        ...paragraph,
        firstLine: undefined,
        left: 18,
      },
      quote: most("quote") ?? {
        ...paragraph,
        left: 36,
        right: 36,
        italic: true,
      },
    },
    header: layout.header,
    footer: layout.footer,
  };
}
