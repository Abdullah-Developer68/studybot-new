import type { JSONContent } from "@tiptap/core";
import { markdownToJson } from "@/lib/editor/markdown-doc";
import type { DocxSource } from "@/lib/layout/docx-source";
import { unitsBeforeColumns } from "@/lib/layout/docx-sections";
import { inlineText, unitsOf } from "@/lib/layout/units";
import { DATE_PATTERN } from "./front-matter";

// Finds the cover of an uploaded template that doesn't mark where the assignment goes, and
// writes the student's details over the ones it was saved with.

const MAX_COVER_UNITS = 40;
const MAX_COVER_WORDS = 160;

const plain = (node: JSONContent) =>
  inlineText(node).replace(/\s+/g, " ").trim();
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

type Detail =
  "title" | "name" | "course" | "instructor" | "university" | "date";

const LABELS: Array<[Detail, RegExp]> = [
  ["title", /^((assignment|paper|project|report|essay)\s+)?(title|topic)$/i],
  [
    "name",
    /^((student('s)?|full|your)\s+)?name$|^(submitted|prepared|written) by$|^(author|student)$/i,
  ],
  ["course", /^(course|module|subject|class|unit)(\s+(name|title|code))?$/i],
  [
    "instructor",
    /^((course\s+)?(instructor|teacher|professor|lecturer|tutor|supervisor)('s)?(\s+name)?|submitted to)$/i,
  ],
  ["university", /^(university|college|school|institution|institute)$/i],
  ["date", /^((due|submission)\s+)?date$|^(submitted|due) on$/i],
];

const KEYS: Record<Detail, string> = {
  title: "assignment_title",
  name: "student_name",
  course: "course",
  instructor: "instructor",
  university: "university",
  date: "due_date",
};

const isBlank = (text: string) =>
  !text.replace(/[\s_.\u2026\-\u2013]/g, "") || /^[[<(].*[\])>]$/.test(text);

function detailOf(label: string): Detail | null {
  const text = label.replace(/\s+/g, " ").trim();
  return LABELS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

// A new value for a labelled detail, or null to leave it as it is
function valueFor(
  detail: Detail,
  now: string,
  data: Record<string, string>,
): string | null {
  const value = data[KEYS[detail]]?.trim();
  if (!value) return null;
  // Only the student's own details are sure to replace a value typed by someone else
  const own = detail === "title" || detail === "name" || detail === "course";
  return own || isBlank(now) ? value : null;
}

// Replaces a paragraph's text between two places, in the look the text there had
function replaceFrom(
  node: JSONContent,
  at: number,
  value: string,
  to = Infinity,
): JSONContent {
  const before: JSONContent[] = [];
  const after: JSONContent[] = [];
  let marks: JSONContent["marks"];
  let position = 0;
  let found = false;
  for (const child of node.content ?? []) {
    const text = child.type === "text" ? (child.text ?? "") : inlineText(child);
    const end = position + text.length;
    if (end <= at) {
      before.push(child);
      if (!found) marks = child.marks;
    } else if (position >= to) {
      after.push(child);
    } else {
      if (position < at)
        before.push({ ...child, text: text.slice(0, at - position) });
      if (end > to) after.push({ ...child, text: text.slice(to - position) });
      if (!found && text.slice(Math.max(0, at - position)).trim()) {
        marks = child.marks;
        found = true;
      }
    }
    position = end;
  }
  const own = { type: "text", text: value, ...(marks ? { marks } : {}) };
  return { ...node, content: [...before, own, ...after] };
}

function fillLine(
  node: JSONContent,
  data: Record<string, string>,
): JSONContent {
  const text = inlineText(node);
  const match = text.match(/^(\s*)([^:]{2,40}?)(\s*:\s*)(.*)$/);
  const detail = match && detailOf(match[2]);
  if (!detail) return node;
  const value = valueFor(detail, match[4], data);
  if (value === null || value === match[4].trim()) return node;
  const at = match[1].length + match[2].length + match[3].length;
  const gap = /\s$/.test(match[3]) ? "" : " ";
  return replaceFrom(node, at, gap + value);
}

// Details laid out as a table: a label in one cell, its value in the next
function fillTable(
  node: JSONContent,
  data: Record<string, string>,
): JSONContent {
  return {
    ...node,
    content: node.content?.map((row) => {
      const cells = row.content ?? [];
      return {
        ...row,
        content: cells.map((cell, i) => {
          const own = {
            ...cell,
            content: cell.content?.map((p) => fillLine(p, data)),
          };
          const label = i ? plain(cells[i - 1]).replace(/\s*:$/, "") : "";
          const detail = label ? detailOf(label) : null;
          const first = cell.content?.[0];
          if (!detail || !first || (cell.content?.length ?? 0) > 1) return own;
          const value = valueFor(detail, plain(cell), data);
          return value === null
            ? own
            : { ...cell, content: [replaceFrom(first, 0, value)] };
        }),
      };
    }),
  };
}

type Range = {
  units: number;
  // The text after it starts on a new page
  breaks: boolean;
};

const NO_COVER: Range = { units: 0, breaks: false };

// The units that make up the cover, none when the template starts with its text
function coverRange(source: DocxSource): Range {
  const { units, looks } = source;
  const short = (count: number) =>
    count > 0 &&
    count <= MAX_COVER_UNITS &&
    units.slice(0, count).reduce((n, u) => n + words(u.text), 0) <=
      MAX_COVER_WORDS;
  const at = units.findIndex(
    (u, i) => u.kind === "pageBreak" || (i > 0 && looks[i].pageBreak),
  );
  if (short(at)) {
    return {
      units: units[at].kind === "pageBreak" ? at + 1 : at,
      breaks: true,
    };
  }
  const heading = unitsBeforeColumns(source);
  return short(heading) ? { units: heading, breaks: false } : NO_COVER;
}

const PERSON =
  /^(by\s+)?[\p{Lu}][\p{L}.'\u2019-]*(\s+[\p{Lu}][\p{L}.'\u2019-]*){1,4}((,|\s+and|\s*&)\s+[\p{Lu}][\p{L}.'\u2019-]*(\s+[\p{Lu}][\p{L}.'\u2019-]*){1,4})*$/u;
const NOT_PERSON =
  /\b(university|college|school|institute|department|faculty|course|report|essay|assignment|project|january|february|march|april|may|june|july|august|september|october|november|december)\b/i;

const DATE = new RegExp(`^${DATE_PATTERN}$`, "i");
const COURSE_CODE = /^[A-Z]{2,5}[ -]?\d{3,4}[A-Z]?$/;

// "BIO 214 \u00b7 Dr. A. Rahman": an old course code or date without a label
function fillParts(
  node: JSONContent,
  data: Record<string, string>,
): JSONContent {
  if (node.type !== "paragraph") return node;
  let filled = node;
  let from = 0;
  for (const part of inlineText(node).split(
    /(\s*[\u00b7|\u2022]\s*|\s{3,}|\t|\n)/,
  )) {
    const old = part.trim();
    const value = DATE.test(old)
      ? data.due_date?.trim()
      : COURSE_CODE.test(old)
        ? data.course?.trim()
        : "";
    if (value && value !== old) {
      const at = from + part.indexOf(old);
      filled = replaceFrom(filled, at, value, at + old.length);
      from += value.length - old.length;
    }
    from += part.length;
  }
  return filled;
}

// The cover as editor content, with this assignment's details
export function coverOf(
  source: DocxSource,
  data: Record<string, string>,
  // Units at the start that hold {{fields}}
  filledUnits = 0,
): { nodes: JSONContent[]; units: number } {
  const range = coverRange(source);
  const length = range.units || filledUnits;
  if (!length) return { nodes: [], units: 0 };
  const nodes: JSONContent[] = [];
  const sizes: Array<number | undefined> = [];
  let units = 0;
  for (const node of markdownToJson(source.markdown).content ?? []) {
    if (units >= length) break;
    sizes.push(source.looks[units]?.size);
    nodes.push(node);
    units += unitsOf({ type: "doc", content: [node] }).length;
  }
  const filled = nodes.map((node) =>
    node.type === "table"
      ? fillTable(node, data)
      : fillParts(fillLine(node, data), data),
  );

  const title = data.assignment_title?.trim();
  const shown = filled.some(
    (n) => title && plain(n).toLowerCase().includes(title.toLowerCase()),
  );
  if (title && !shown) {
    // The largest line is the old title, unless it names the school or is a label
    const candidates = filled
      .map((node, i) => ({ node, i, text: plain(node), size: sizes[i] ?? 0 }))
      .filter(
        ({ node, text }) =>
          (node.type === "paragraph" || node.type === "heading") &&
          text &&
          !text.includes(":") &&
          !/\b(university|college|school|institute|department|faculty)\b/i.test(
            text,
          ),
      );
    const top = Math.max(0, ...candidates.map((c) => c.size));
    const others = candidates.filter((c) => c.size < top);
    const best =
      candidates.find((c) => c.node.type === "heading" && c.size === top) ??
      (others.length ? candidates.find((c) => c.size === top) : undefined);
    if (best) {
      filled[best.i] = replaceFrom(best.node, 0, title);
      // The line under the old title is the old author
      const next = filled.findIndex((n, i) => i > best.i && plain(n));
      const author = next > 0 ? plain(filled[next]) : "";
      const name = data.student_name?.trim();
      if (name && PERSON.test(author) && !NOT_PERSON.test(author)) {
        const by = author.match(/^by\s+/i)?.[0].length ?? 0;
        filled[next] = replaceFrom(filled[next], by, name);
      }
    }
  }
  if (range.breaks && nodes.at(-1)?.type !== "pageBreak") {
    filled.push({ type: "pageBreak" });
  }
  return { nodes: filled, units };
}

// Units up to the last one near the start that holds a {{field}}
export function leadingFieldUnits(source: DocxSource): number {
  return (
    source.units
      .slice(0, 20)
      .findLastIndex((u) => /\{\{[^{}]+\}\}/.test(u.text)) + 1
  );
}
