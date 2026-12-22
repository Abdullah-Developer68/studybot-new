import "server-only";
import type { JSONContent } from "@tiptap/core";
import type { Element } from "@xmldom/xmldom";
import { unzipSync, zipSync } from "fflate";
import { OfficeConverter, OfficeTemplate } from "officeparser";
import { sofficeConvert } from "@/lib/docx-to-pdf";
import {
  type ImageMap,
  PAGE_BREAK,
  blocksFromTiptap,
  blocksXml,
  createWriter,
} from "@/lib/layout/docx-writer";
import {
  DocumentRels,
  type Pkg,
  W,
  all,
  children,
  fragment,
  parseXml,
  readPart,
  sectionOf,
  serialize,
  setParagraphProp,
  textOf,
  wAttr,
  writePart,
} from "@/lib/layout/ooxml";
import { CONTENT_TAGS, isContentTag } from "@/lib/editor/content-tag";
import { coverOf, leadingFieldUnits } from "@/lib/export/cover";
import { withFrontMatter } from "@/lib/export/front-matter";
import { patchDocx } from "@/lib/layout/docx-patch";
import { keepBodySection } from "@/lib/layout/docx-sections";
import { type DocxSource, readDocxSource } from "@/lib/layout/docx-source";
import { type Unit, unitsOf } from "@/lib/layout/units";
import { jsonToMarkdown, markdownToJson } from "@/lib/editor/markdown-doc";
import type { AttachmentKind } from "@/types/chat";
import type { DocumentLayout } from "@/types/layout";
import type { TemplateFieldSource } from "@/types/template";

// How an assignment is placed into an uploaded template:
// 1. {{fields}} are filled everywhere (body, headers, footers) by officeparser's OfficeTemplate,
//    which keeps the template's own formatting.
// 2. The assignment goes where {{content}} sits. Without that tag it takes the place of the
//    template's own text: the cover stays, and new text looks like the text it replaces.
// 3. Headings, lists, tables, images and page breaks use the template's Word styles, so Word's
//    navigation pane, numbering and table look all match the template.

const CONTENT_MARK = "STUDYBOTCONTENTSLOT7f3a9c";

// Case- and space-insensitive text for comparing a title with the cover
function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

const CONTENT_TAG_TEXT = new RegExp(
  `\\{\\{\\s*(${CONTENT_TAGS.join("|")})\\s*\\}\\}`,
  "i",
);

// ---------- Public API ----------

const SOFFICE_KINDS = new Set<AttachmentKind>(["odt", "rtf", "html"]);

// Copy of a template as a DOCX. DOCX stays as uploaded; other formats are converted once.
export async function templateToDocx(
  buffer: Buffer,
  kind: AttachmentKind,
): Promise<Uint8Array> {
  if (kind === "docx") return new Uint8Array(buffer);
  // LibreOffice keeps layout far better for word-processor formats; officeparser is the fallback
  if (SOFFICE_KINDS.has(kind)) {
    const converted = await sofficeConvert(buffer, kind, "docx");
    if (converted) return new Uint8Array(converted);
  }
  const { value } = await OfficeConverter.convert(buffer, "docx", {
    parseConfig: { fileType: kind === "txt" ? "md" : (kind as never) },
  });
  return value as unknown as Uint8Array;
}

function guessSource(key: string): TemplateFieldSource {
  const k = key.toLowerCase();
  if (/title|topic/.test(k)) return "assignment_title";
  if (/instructor|teacher|professor|lecturer|tutor|supervisor/.test(k))
    return "instructor";
  if (/student|author|^name$|full_?name/.test(k)) return "student_name";
  if (/course|module|class|subject|unit/.test(k)) return "course";
  if (/due|date|deadline/.test(k)) return "due_date";
  if (/university|school|college|institution|faculty/.test(k))
    return "university";
  return "custom";
}

export type DetectedField = {
  key: string;
  label: string;
  fillFrom: TemplateFieldSource;
};

// Lists the {{fields}} a DOCX template uses and whether it has a {{content}} slot
export async function inspectTemplate(docx: Uint8Array): Promise<{
  fields: DetectedField[];
  hasContentSlot: boolean;
}> {
  const tags = await OfficeTemplate.tags(docx).catch(() => []);
  const keys = new Set<string>();
  let hasContentSlot = false;
  for (const tag of tags) {
    if (tag.kind !== "field") continue;
    for (const field of tag.fields) {
      if (isContentTag(field)) {
        hasContentSlot = true;
      } else {
        keys.add(field);
      }
    }
  }
  return {
    hasContentSlot,
    fields: [...keys].map((key) => ({
      key,
      label: key
        .replace(/[._-]+/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase()),
      fillFrom: guessSource(key),
    })),
  };
}

export type FieldSourceValues = Record<TemplateFieldSource, string>;

// Values for every field the template reads: known sources first, then per-assignment overrides
export function buildFieldData(
  fields: Array<{ key: string; fillFrom: TemplateFieldSource }>,
  sources: FieldSourceValues,
  overrides: Record<string, string>,
): Record<string, string> {
  const data: Record<string, string> = {
    paper_title: sources.assignment_title,
    title: sources.assignment_title,
    assignment_title: sources.assignment_title,
    student_name: sources.student_name,
    name: sources.student_name,
    course: sources.course,
    instructor: sources.instructor,
    university: sources.university,
    due_date: sources.due_date,
    date: sources.due_date,
  };
  for (const f of fields) {
    data[f.key] =
      f.fillFrom === "custom" ? (data[f.key] ?? "") : sources[f.fillFrom];
  }
  return { ...data, ...overrides };
}

// Fills {{key}} placeholders in plain text (used for a template's Markdown outline)
export function fillTextFields(
  text: string,
  data: Record<string, string>,
): string {
  return text.replace(
    /\{\{\s*([\p{L}\p{N}_.-]+)\s*\}\}/gu,
    (match, key: string) => (isContentTag(key) ? "" : (data[key] ?? match)),
  );
}

// Fills {{fields}} in the whole file and leaves a mark where {{content}} was
async function fillTags(
  template: Uint8Array,
  fieldData: Record<string, string>,
): Promise<Uint8Array> {
  const data: Record<string, string> = { ...fieldData };
  // Tags are matched as typed, so {{Content}} or {{BODY}} need their own entry
  const tags = await OfficeTemplate.tags(template).catch(() => []);
  const contentKeys = new Set<string>(CONTENT_TAGS);
  for (const tag of tags) {
    if (tag.kind !== "field") continue;
    for (const field of tag.fields) {
      if (isContentTag(field)) contentKeys.add(field);
    }
  }
  for (const key of contentKeys) data[key] = CONTENT_MARK;
  try {
    return (await OfficeTemplate.render(template, {
      data,
      onMissing: "empty",
    })) as Uint8Array;
  } catch (err) {
    // A template whose tags can't be read still exports, with its tags left as typed
    console.error("[template-docx] field fill failed:", err);
    return template;
  }
}

export async function renderAssignmentIntoTemplate(params: {
  template: Uint8Array;
  // Document content as the editor's JSON, and the pictures it uses
  content: JSONContent;
  images?: ImageMap;
  fieldData: Record<string, string>;
  // Address in the document of each picture that came with the template
  addresses?: Record<string, string>;
}): Promise<Buffer> {
  const filled = await fillTags(params.template, params.fieldData);

  const pkg: Pkg = unzipSync(filled);
  const docXml = readPart(pkg, "word/document.xml");
  if (!docXml) throw new Error("Template has no word/document.xml");
  const document = parseXml(docXml);
  const body = children(document.documentElement!, W, "body")[0];
  if (!body) throw new Error("Template has no document body");

  const rels = new DocumentRels(readPart(pkg, "word/_rels/document.xml.rels"));
  const sectPr = children(body, W, "sectPr")[0] ?? null;

  // If the fill step failed, the tag is still there as typed
  const slot =
    all(body, W, "p").find((p) => {
      const text = textOf(p);
      return text.includes(CONTENT_MARK) || CONTENT_TAG_TEXT.test(text);
    }) ?? null;
  if (!slot) return renderOverTemplate(filled, params);
  const slotPPr = children(slot, W, "pPr")[0];
  const slotStyle = slotPPr ? children(slotPPr, W, "pStyle")[0] : undefined;
  const slotRun = all(slot, W, "r").find((r) =>
    textOf(r).includes(CONTENT_MARK),
  );

  const ctx = createWriter({
    pkg,
    document,
    rels,
    sectPr: sectionOf(slot, sectPr),
    images: params.images ?? new Map(),
    bodyStyleId: slotStyle ? wAttr(slotStyle, "val") : null,
    bodyRunProps: slotRun ? (children(slotRun, W, "rPr")[0] ?? null) : null,
  });

  let blocks = blocksFromTiptap(params.content);
  // Drop the opening title only when the cover already shows that same text
  const first = blocks[0];
  if (first?.kind === "title") {
    const titleText = normalizeText(first.runs.map((r) => r.text).join(""));
    const coverText = normalizeText(
      all(body, W, "p")
        .filter((p) => p !== slot)
        .map(textOf)
        .join("\n"),
    );
    if (titleText && coverText.includes(titleText)) blocks = blocks.slice(1);
  }

  const nodes = fragment(blocksXml(blocks, ctx), document);

  const parent = slot.parentNode!;
  // "Page break before" on the {{content}} line moves to the first inserted paragraph
  if (slotPPr && children(slotPPr, W, "pageBreakBefore").length) {
    const firstNode = nodes[0] as Element | undefined;
    if (firstNode?.localName === "p") {
      setParagraphProp(firstNode, "pageBreakBefore", "<w:pageBreakBefore/>");
    } else {
      nodes.unshift(...fragment(PAGE_BREAK, document));
    }
  }
  for (const node of nodes) parent.insertBefore(node, slot);
  const slotSection = slotPPr ? children(slotPPr, W, "sectPr")[0] : undefined;
  if (slotSection) {
    // The line ends a section: keep it, emptied, so the page setup after it survives
    for (const child of Array.from(slot.childNodes)) {
      if (child !== slotPPr) slot.removeChild(child);
    }
    // Its page break already moved to the first inserted paragraph
    for (const el of children(slotPPr!, W, "pageBreakBefore")) {
      slotPPr!.removeChild(el);
    }
  } else {
    // Table cells and text boxes must end with a paragraph
    const needsParagraph =
      (parent.localName === "tc" || parent.localName === "txbxContent") &&
      (nodes.length === 0 || nodes.at(-1)?.localName !== "p");
    if (needsParagraph) {
      parent.insertBefore(fragment("<w:p/>", document)[0], slot);
    }
    parent.removeChild(slot);
  }

  ctx.numbering.save();
  writePart(pkg, "word/document.xml", serialize(document));
  writePart(pkg, "word/_rels/document.xml.rels", serialize(rels.doc));

  // A {{content}} tag typed in a header or footer has nowhere to go; drop it there
  for (const path of Object.keys(pkg)) {
    if (/^word\/(header|footer)\d*\.xml$/.test(path)) {
      const part = readPart(pkg, path)!;
      if (part.includes(CONTENT_MARK))
        writePart(pkg, path, part.replaceAll(CONTENT_MARK, ""));
    }
  }

  return Buffer.from(zipSync(pkg, { level: 6 }));
}

// Chats write sections as second-level headings. Where the template uses its first level for
// them and the title sits on the cover, headings move up so they get the look of its sections.
function matchLevels(
  content: JSONContent[],
  template: Unit[],
  from: number,
): JSONContent[] {
  const top = (list: number[]) => (list.length ? Math.min(...list) : 0);
  const own = content.slice(from).filter((n) => n.type === "heading");
  const level = (n: JSONContent) => Number(n.attrs?.level) || 1;
  const levels = template
    .filter((u) => u.kind === "heading")
    .map((u) => u.level);
  const wanted = top(levels);
  if (!from || levels.filter((l) => l === wanted).length < 2) return content;
  const shift = top(own.map(level)) - wanted;
  if (shift <= 0) return content;
  return content.map((n, i) =>
    i >= from && n.type === "heading"
      ? { ...n, attrs: { ...n.attrs, level: level(n) - shift } }
      : n,
  );
}

type TemplateFile = {
  template: Uint8Array;
  fieldData: Record<string, string>;
  addresses?: Record<string, string>;
};

async function readCover(filled: Uint8Array, params: TemplateFile) {
  const { template, fieldData, addresses = {} } = params;
  const source = await readDocxSource(
    filled,
    (key) => addresses[key] ?? `template:${key}`,
  );
  const typed = await readDocxSource(template, (key) => key);
  return {
    source,
    cover: coverOf(source, fieldData, leadingFieldUnits(typed)),
  };
}

// What an uploaded template without {{content}} holds, with the details filled in: its cover,
// and the text the assignment takes the place of
export async function openTemplate(params: TemplateFile): Promise<{
  cover: JSONContent[];
  rest: JSONContent[];
  // How the cover looks in the file
  look: Pick<DocumentLayout, "markdown" | "looks"> | null;
}> {
  const filled = await fillTags(params.template, params.fieldData);
  const { source, cover } = await readCover(filled, params);
  const nodes = markdownToJson(source.markdown).content ?? [];
  let units = 0;
  const at = nodes.findIndex((node) => {
    if (units >= cover.units) return true;
    units += unitsOf({ type: "doc", content: [node] }).length;
    return false;
  });
  return {
    cover: cover.nodes,
    rest: at < 0 ? [] : nodes.slice(at),
    look: coverLook(source, cover),
  };
}

function coverLook(
  source: DocxSource,
  cover: { units: number; nodes: JSONContent[] },
): Pick<DocumentLayout, "markdown" | "looks"> | null {
  const all = { type: "doc", content: cover.nodes };
  // The page break after the cover may be added to what the file has
  const isAdded = unitsOf(all).length === cover.units + 1;
  const doc = isAdded ? { ...all, content: cover.nodes.slice(0, -1) } : all;
  const units = unitsOf(doc);
  if (!units.length || units.length !== cover.units) return null;
  const looks = units.map(({ text }, i) => {
    const look = source.looks[i];
    if (text === source.units[i].text || !look.runs) return look;
    // A new name takes the look of the old one; mixed looks can't be carried over
    const [run] = look.runs;
    const isWhole = look.runs.length === 1;
    return {
      ...look,
      runs: isWhole ? [{ ...run, from: 0, to: text.length }] : [],
    };
  });
  return { markdown: jsonToMarkdown(doc), looks };
}

// A template without {{content}}: its cover stays and the rest makes room for the assignment
async function renderOverTemplate(
  filled: Uint8Array,
  params: Parameters<typeof renderAssignmentIntoTemplate>[0],
): Promise<Buffer> {
  const { images = new Map() } = params;
  const { source, cover } = await readCover(filled, params);
  const content = matchLevels(
    withFrontMatter(params.content.content ?? [], cover.nodes),
    source.units.slice(cover.units),
    cover.nodes.length,
  );
  keepBodySection(source, cover.units);
  return Buffer.from(
    patchDocx({
      source,
      bytes: filled,
      content: { type: "doc", content },
      images,
      fixed: content[0] === cover.nodes[0] ? cover.units : 0,
    }),
  );
}
