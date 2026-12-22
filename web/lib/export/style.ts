import type { JSONContent } from "@tiptap/core";
import { docxLayout, readDocxSource } from "@/lib/layout/docx-source";
import type { ImageMap } from "@/lib/layout/docx-writer";
import { styleOfLayout } from "@/lib/layout/page-style";
import type { Unit } from "@/lib/layout/units";
import { renderAssignmentIntoTemplate } from "@/lib/template-docx";
import type { PageStyle } from "@/types/layout";

// How text will look in a template's export, so the editor can show the same page. It is
// measured on a real export of a short sample rather than guessed.

const MARK = "\u2063sample";

const text = (value: string): JSONContent[] => [
  { type: "text", text: value + MARK },
];

const SAMPLE: JSONContent[] = [
  { type: "heading", attrs: { level: 1 }, content: text("Title") },
  { type: "paragraph", content: text("Body") },
  { type: "heading", attrs: { level: 2 }, content: text("Heading") },
  { type: "heading", attrs: { level: 3 }, content: text("Smaller") },
  {
    type: "bulletList",
    content: [
      {
        type: "listItem",
        content: [{ type: "paragraph", content: text("Item") }],
      },
    ],
  },
  {
    type: "blockquote",
    content: [{ type: "paragraph", content: text("Quote") }],
  },
];

export async function styleOfTemplate(
  template: Uint8Array,
): Promise<PageStyle> {
  // With the title on a cover the export may move the sections up a level, so they are
  // measured without a title among them
  const [whole, sections] = await Promise.all([
    measure(template, SAMPLE),
    measure(template, SAMPLE.slice(1)),
  ]);
  const { heading2, heading3 } = sections.looks;
  return { ...whole, looks: { ...whole.looks, heading2, heading3 } };
}

async function measure(
  template: Uint8Array,
  content: JSONContent[],
): Promise<PageStyle> {
  const images: ImageMap = new Map();
  const sample = await renderAssignmentIntoTemplate({
    template,
    content: { type: "doc", content },
    images,
    fieldData: {},
  });
  const source = await readDocxSource(new Uint8Array(sample), (key) => key);
  // Only the sample counts, not text the template brought along
  const kept = source.units
    .map((unit, i) => ({ unit, look: source.looks[i] }))
    .filter(({ unit }) => unit.text.includes(MARK));
  const layout = docxLayout(source, {});
  return styleOfLayout({
    ...layout,
    markdown: kept.map(({ unit }) => markdownOf(unit)).join("\n\n"),
    looks: kept.map(({ look }) => look),
  });
}

// Read back, a heading or quote may look like plain text, so the word tells what it was
const MARKDOWN: Record<string, string> = {
  Title: "# Title",
  Body: "Body",
  Heading: "## Heading",
  Smaller: "### Smaller",
  Item: "- Item",
  Quote: "> Quote",
};

const markdownOf = (unit: Unit) =>
  MARKDOWN[unit.text.replace(MARK, "")] ?? "Body";
