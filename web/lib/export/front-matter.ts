import type { JSONContent } from "@tiptap/core";
import { markdownToJson } from "@/lib/editor/markdown-doc";
import { inlineText } from "@/lib/layout/units";
import type { TemplatePageSetup } from "@/types/template";

// What a built-in template puts before the text: the title, and lines such as name and course.

const FIELD = /\{\{\s*[\p{L}\p{N}_.-]+\s*\}\}/u;

// Outlines list fields on lines of their own; Markdown would join those into one line
export function separateFieldLines(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  lines.forEach((line, i) => {
    const prev = lines[i - 1];
    const splits =
      prev?.trim() && line.trim() && (FIELD.test(line) || FIELD.test(prev));
    // Table rows belong together
    if (splits && !line.trim().startsWith("|")) out.push("");
    out.push(line);
  });
  return out.join("\n");
}

const plain = (node: JSONContent) =>
  inlineText(node).replace(/\s+/g, " ").trim();

const MONTH =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const DAY = "\\d{1,2}(?:st|nd|rd|th)?";
export const DATE_PATTERN = `(?:${DAY}\\s+${MONTH},?\\s+\\d{4}|${MONTH}\\s+(?:${DAY},?\\s+)?\\d{4}|\\d{1,4}[./-]\\d{1,2}[./-]\\d{2,4})`;
const DATES = new RegExp(DATE_PATTERN, "gi");

// Text of an opening line. A due date changes from day to day, so any date counts the same.
const openingText = (node: JSONContent) => plain(node).replace(DATES, "\u0001");

// Splits an outline into the lines holding fields and the sections after them
export function splitOutline(markdown: string): {
  front: JSONContent[];
  sections: JSONContent[];
} {
  const nodes =
    markdownToJson(separateFieldLines(markdown), { templateFields: true })
      .content ?? [];
  let end = 0;
  nodes.forEach((node, i) => {
    const simple = node.type === "paragraph" || node.type === "heading";
    if (i === end && simple && FIELD.test(inlineText(node))) end = i + 1;
  });
  if (nodes[end]?.type === "pageBreak" && end > 0) end += 1;
  return { front: nodes.slice(0, end), sections: nodes.slice(end) };
}

// Replaces field chips with their values, dropping lines whose fields are all empty
export function fillNodes(
  nodes: JSONContent[],
  data: Record<string, string>,
): JSONContent[] {
  const fill = (node: JSONContent): JSONContent => {
    if (node.type === "templateField") {
      return { type: "text", text: data[String(node.attrs?.key)] || "\u0000" };
    }
    if (!node.content) return node;
    const content = node.content.map(fill);
    const blank = content.filter((c) => c.text === "\u0000").length;
    const kept = content.filter((c) => c.text !== "\u0000");
    const rest = kept
      .map((c) => c.text ?? "")
      .join("")
      .trim();
    // "Instructor:" without an instructor says nothing
    const empty =
      blank > 0 && (!rest || /[:\-\u2013]$|^submitted by$/i.test(rest));
    return { ...node, content: empty ? [] : kept };
  };
  return nodes
    .map((node) => ({ before: node, after: fill(node) }))
    .filter(
      ({ before, after }) => !FIELD.test(inlineText(before)) || plain(after),
    )
    .map(({ after }) => after);
}

// Titles that stand on a page of their own
export function hasCoverPage(template: {
  category: string;
  description: string | null;
  pageSetup: TemplatePageSetup;
}): boolean {
  return (
    template.pageSetup.coverPage ??
    (template.category === "cover_page" ||
      /title page|cover (sheet|page)/i.test(template.description ?? ""))
  );
}

const centered = (node: JSONContent): JSONContent => ({
  ...node,
  attrs: { ...node.attrs, textAlign: "center" },
});

const line = (text: string): JSONContent => ({
  type: "paragraph",
  attrs: { textAlign: "center" },
  content: [{ type: "text", text }],
});

// The filled opening of a document made from a built-in template
export function frontMatter(params: {
  markdown: string;
  coverPage: boolean;
  data: Record<string, string>;
}): JSONContent[] {
  const { data, coverPage } = params;
  const front = fillNodes(splitOutline(params.markdown).front, data).filter(
    (n) => n.type !== "pageBreak",
  );
  if (!coverPage) {
    // A title above its lines is a heading block; lines above a title stay at the left
    return front[0]?.type === "heading"
      ? front.map((n) => (n.type === "paragraph" ? centered(n) : n))
      : front;
  }
  const lines = front.map((n) => (n.type === "paragraph" ? centered(n) : n));
  if (!lines.some((n) => n.type === "paragraph")) {
    for (const key of ["student_name", "course", "instructor", "due_date"]) {
      if (data[key]) lines.push(line(data[key]));
    }
  }
  const drop = Array.from({ length: 6 }, () => ({ type: "paragraph" }));
  return [...drop, ...lines, { type: "pageBreak" }];
}

// True when most of the opening lines already stand at the start of a document
export function startsWith(
  content: JSONContent[],
  front: JSONContent[],
): boolean {
  const wanted = front.map(openingText).filter(Boolean);
  if (!wanted.length) return true;
  const opening = content
    .slice(0, front.length + 12)
    .map(openingText)
    .filter(Boolean);
  const found = wanted.filter((w) => opening.some((o) => o === w)).length;
  // The title alone may also be the document's own heading
  return wanted.length === 1 ? found === 1 : found > wanted.length / 2;
}

// Puts the opening before a document unless it is there already
export function withFrontMatter(
  content: JSONContent[],
  front: JSONContent[],
): JSONContent[] {
  if (!front.length || startsWith(content, front)) return content;
  const first = content.findIndex((n) => plain(n) || n.type !== "paragraph");
  const own = content[first];
  // The document's own title isn't needed when the opening shows it already
  const repeats =
    own?.type === "heading" &&
    front.some((n) => plain(n).toLowerCase() === plain(own).toLowerCase());
  return [...front, ...(repeats ? content.slice(first + 1) : content)];
}

// Takes a template's opening off again, before another template puts its own there
export function withoutFrontMatter(
  content: JSONContent[],
  front: JSONContent[],
): JSONContent[] {
  if (!front.length || !startsWith(content, front)) return content;
  const lines = new Set(front.map(openingText));
  const pictures = new Set(front.map((n) => n.attrs?.src).filter(Boolean));
  let end = 0;
  let title: JSONContent | null = null;
  while (end < content.length) {
    const node = content[end];
    const text = openingText(node);
    const ours =
      node.type === "pageBreak" ||
      (node.type === "image" && pictures.has(node.attrs?.src)) ||
      (text ? lines.has(text) : node.type === "paragraph");
    if (!ours) break;
    if (node.type === "heading") title ??= node;
    end += 1;
    if (node.type === "pageBreak") break;
  }
  const rest = content.slice(end);
  return title ? [title, ...rest] : rest;
}

// Moves a document from one template's opening to another's, without losing its title when
// the new one doesn't show it
export function swapOpening(
  content: JSONContent[],
  {
    from,
    to,
    title,
  }: { from: JSONContent[]; to: JSONContent[]; title: string },
): JSONContent[] {
  let rest = withoutFrontMatter(content, from);
  const shown = (nodes: JSONContent[]) =>
    nodes.some((n) => plain(n).toLowerCase() === title.trim().toLowerCase());
  if (rest !== content && title.trim() && shown(from) && !shown(rest)) {
    const heading = {
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: title.trim() }],
    };
    rest = [heading, ...rest];
  }
  return withFrontMatter(rest, to);
}
