import "server-only";
import type { JSONContent } from "@tiptap/core";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { aiScans, assignments, templates } from "@/drizzle/schema";
import {
  docMarkdown,
  jsonToMarkdown,
  markdownToJson,
  withMarkdown,
} from "@/lib/editor/markdown-doc";
import {
  splitOutline,
  swapOpening,
  withFrontMatter,
} from "@/lib/export/front-matter";
import {
  type LoadedTemplate,
  loadTemplate,
  templateStyle,
} from "@/lib/export/load";
import { openingOf } from "@/lib/export/render";
import { styleOfLayout } from "@/lib/layout/page-style";
import { buildParagraphResults } from "@/lib/scan-scoring";
import { templateUsableBy } from "@/lib/template-access";
import { openTemplate } from "@/lib/template-docx";
import type {
  AiScanResult,
  AssignmentDetail,
  AssignmentDoc,
  AssignmentSummary,
  SentenceScore,
} from "@/types/assignment";
import type { DocumentLayout } from "@/types/layout";
import { countDocWords } from "@/lib/word-count";

// Creating, opening and changing the document of an assignment. It is always saved as Markdown.

type AssignmentRow = typeof assignments.$inferSelect;

const MAX_MARKDOWN = 4_000_000;

// The parts of a document the editor may change. Blocks always come from the Markdown.
export const docInputSchema = z.object({
  markdown: z.string().max(MAX_MARKDOWN),
  font: z.string().max(80).optional(),
  fontSize: z.number().min(6).max(40).optional(),
  lineSpacing: z.enum(["single", "1.5", "double"]).optional(),
  headerFooter: z
    .object({
      headerLeft: z.string().max(300),
      headerCenter: z.string().max(300),
      headerRight: z.string().max(300),
      footerLeft: z.string().max(300),
      footerCenter: z.string().max(300),
      footerRight: z.string().max(300),
      differentFirstPage: z.boolean(),
      differentOddEven: z.boolean(),
      showPageNumbers: z.boolean(),
      startNumber: z.number().int().min(0).max(9999),
    })
    .optional(),
});

export type DocInput = z.infer<typeof docInputSchema>;

export function applyDocInput(
  doc: AssignmentDoc,
  input: DocInput,
): AssignmentDoc {
  const { markdown, ...settings } = input;
  return withMarkdown({ ...doc, ...settings, metaLine: "" }, markdown);
}

export const EMPTY_DOC: AssignmentDoc = {
  font: "Times New Roman",
  fontSize: 12,
  lineSpacing: "double",
  metaLine: "",
  blocks: [],
};

const detailsOf = (
  row: Pick<AssignmentRow, "title" | "course" | "fieldValues">,
) => ({
  title: row.title,
  course: row.course,
  values: (row.fieldValues ?? {}) as Record<string, unknown>,
});

const paragraph = (text = ""): JSONContent => ({
  type: "paragraph",
  ...(text ? { content: [{ type: "text", text }] } : {}),
});

const heading = (text: string): JSONContent => ({
  type: "heading",
  attrs: { level: 1 },
  content: [{ type: "text", text }],
});

// The document as Markdown. Older ones kept name and course in a line of their own, outside
// the text: with a template its opening shows them, otherwise the line becomes a paragraph.
export function openDoc(
  row: Pick<AssignmentRow, "doc">,
  opening: JSONContent[] | null,
): AssignmentDoc {
  const doc = { ...EMPTY_DOC, ...(row.doc as AssignmentDoc) };
  if (typeof doc.markdown === "string") return withMarkdown(doc, doc.markdown);
  let content = markdownToJson(docMarkdown(doc)).content ?? [];
  if (opening?.length) {
    content = withFrontMatter(content, opening);
  } else if (doc.metaLine?.trim()) {
    const at = content[0]?.type === "heading" ? 1 : 0;
    content = [
      ...content.slice(0, at),
      paragraph(doc.metaLine.trim()),
      ...content.slice(at),
    ];
  }
  return withMarkdown(
    { ...doc, metaLine: "" },
    jsonToMarkdown({ type: "doc", content }),
  );
}

// Older documents need their template's opening to be complete
export async function openAssignment(
  row: AssignmentRow,
): Promise<AssignmentDoc> {
  const isOld = typeof (row.doc as AssignmentDoc)?.markdown !== "string";
  const template =
    isOld && row.templateId
      ? await loadTemplate(row.templateId, row.userId, detailsOf(row))
      : null;
  const opening =
    template && !template.shell ? await openingOf(template) : null;
  return openDoc(row, opening);
}

// What a new document starts with
async function startContent(
  title: string,
  template: LoadedTemplate | null,
  markdown: string | undefined,
): Promise<JSONContent[]> {
  const written = markdown?.trim()
    ? (markdownToJson(markdown).content ?? [])
    : null;
  if (!template) return written ?? [heading(title), paragraph()];
  if (written) return withFrontMatter(written, await openingOf(template));
  if (!template.shell) {
    const { sections } = splitOutline(template.body.markdown ?? "");
    const front = await openingOf(template);
    return [...front, ...(sections.length ? sections : [paragraph()])];
  }
  if (template.body.hasContentSlot) return [heading(title), paragraph()];
  const { cover, rest } = await openTemplate({
    template: template.shell,
    fieldData: template.data,
    addresses: template.addresses,
  });
  return [...cover, ...rest];
}

const SAMPLE_TEXT = [
  "The text of your assignment goes here. This page shows how paragraphs, headings and page numbers come out when you use this template.",
  "A second paragraph shows the space between paragraphs and how lines are spread over the page. Everything on this page can be changed in the editor.",
];

// What an assignment made with this template would start like
export async function sampleDoc(
  title: string,
  template: LoadedTemplate,
): Promise<AssignmentDoc> {
  const content = await startContent(title, template, undefined);
  if (template.body.hasContentSlot && template.shell) {
    content.splice(1, content.length, ...SAMPLE_TEXT.map(paragraph));
  }
  return withMarkdown(EMPTY_DOC, jsonToMarkdown({ type: "doc", content }));
}

export async function createAssignment(params: {
  userId: string;
  title: string;
  course: string | null;
  templateId?: string | null;
  chatId?: string | null;
  wordTarget?: number | null;
  markdown?: string;
  values?: Record<string, string>;
}): Promise<{
  row: AssignmentRow;
  doc: AssignmentDoc;
  template: LoadedTemplate | null;
}> {
  const { userId, title, course, values = {} } = params;
  const template = params.templateId
    ? await loadTemplate(params.templateId, userId, { title, course, values })
    : null;
  const content = await startContent(title, template, params.markdown);
  const doc = withMarkdown(EMPTY_DOC, jsonToMarkdown({ type: "doc", content }));
  const [row] = await db
    .insert(assignments)
    .values({
      userId,
      chatId: params.chatId ?? null,
      templateId: template?.id ?? null,
      title,
      course,
      fileFormat: "docx",
      doc,
      status: "draft",
      wordTarget: params.wordTarget ?? null,
      fieldValues: values,
    })
    .returning();
  if (template) {
    await db
      .update(templates)
      .set({ usageCount: sql`${templates.usageCount} + 1` })
      .where(eq(templates.id, template.id));
  }
  return { row, doc, template };
}

// The document moved to another template (or none): one opening makes way for the other
export async function changeTemplate(
  row: AssignmentRow,
  doc: AssignmentDoc,
  templateId: string | null,
): Promise<{ doc: AssignmentDoc; templateId: string | null } | null> {
  const [next, before] = await Promise.all([
    templateId ? loadTemplate(templateId, row.userId, detailsOf(row)) : null,
    row.templateId
      ? loadTemplate(row.templateId, row.userId, detailsOf(row))
      : null,
  ]);
  if (templateId && !next) return null;
  let content = swapOpening(markdownToJson(docMarkdown(doc)).content ?? [], {
    from: before ? await openingOf(before) : [],
    to: next ? await openingOf(next) : [],
    title: row.title,
  });
  if (!content.length) content = [paragraph()];
  return {
    doc: withMarkdown(doc, jsonToMarkdown({ type: "doc", content })),
    templateId: next?.id ?? null,
  };
}

export function assignmentSummary(
  row: AssignmentRow,
  doc: AssignmentDoc,
  templateName: string | null,
): AssignmentSummary {
  return {
    id: row.id,
    title: row.title,
    course: row.course,
    templateId: row.templateId,
    templateName,
    fileFormat: row.fileFormat,
    status: row.status,
    aiScore: row.aiScore,
    wordCount: countDocWords(doc),
    wordTarget: row.wordTarget,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function scanResult(
  latest: typeof aiScans.$inferSelect,
  before: typeof aiScans.$inferSelect | undefined,
  doc: AssignmentDoc,
): AiScanResult {
  const sentences = (latest.sentences as SentenceScore[]) ?? [];
  return {
    id: latest.id,
    provider: latest.provider,
    aiPct: Math.round(latest.aiPct),
    mixedPct: Math.round(latest.mixedPct),
    humanPct: Math.round(latest.humanPct),
    verdict: latest.verdict,
    previousAiPct: before ? Math.round(before.aiPct) : null,
    textWords: latest.textWords,
    aiWords: latest.aiWords,
    feedback: latest.feedback,
    flaggedSentences: (latest.flaggedSentences as SentenceScore[]) ?? [],
    sentences,
    paragraphs: buildParagraphResults(doc.blocks, sentences),
    createdAt: latest.createdAt.toISOString(),
  };
}

// The look of an uploaded template's cover, which the page style can't describe
async function coverLook(
  row: AssignmentRow,
): Promise<AssignmentDetail["fileLayout"]> {
  if (!row.templateId) return null;
  try {
    const template = await loadTemplate(
      row.templateId,
      row.userId,
      detailsOf(row),
    );
    if (!template?.shell || template.body.hasContentSlot) return null;
    const { look } = await openTemplate({
      template: template.shell,
      fieldData: template.data,
      addresses: template.addresses,
    });
    return look;
  } catch (err) {
    console.error(`[assignment-docs] cover of ${row.templateId} failed:`, err);
    return null;
  }
}

// Everything the editor needs to show an assignment the way it will be exported
export async function assignmentDetail(
  row: AssignmentRow,
): Promise<AssignmentDetail> {
  const [doc, cover, [template], scans] = await Promise.all([
    openAssignment(row),
    coverLook(row),
    row.templateId
      ? db
          .select({
            id: templates.id,
            name: templates.name,
            docxFileId: templates.docxFileId,
            layout: templates.layout,
            pageSetup: templates.pageSetup,
          })
          .from(templates)
          .where(
            and(eq(templates.id, row.templateId), templateUsableBy(row.userId)),
          )
          .limit(1)
      : [],
    db
      .select()
      .from(aiScans)
      .where(eq(aiScans.assignmentId, row.id))
      .orderBy(desc(aiScans.createdAt))
      .limit(2),
  ]);
  const layout = row.layout as DocumentLayout | null;
  return {
    ...assignmentSummary(row, doc, template?.name ?? null),
    chatId: row.chatId,
    templateId: template ? row.templateId : null,
    templateHasFile: !!template?.docxFileId,
    mixedScore: scans[0] ? Math.round(scans[0].mixedPct) : null,
    doc,
    pageStyle: template
      ? await templateStyle(template)
      : layout
        ? styleOfLayout(layout)
        : null,
    importedFrom: layout?.source ?? null,
    fileLayout: template
      ? cover
      : layout && { markdown: layout.markdown, looks: layout.looks },
    fieldValues: (row.fieldValues as Record<string, string>) ?? {},
    latestScan: scans[0] ? scanResult(scans[0], scans[1], doc) : null,
    previousScanAiPct: scans[1] ? Math.round(scans[1].aiPct) : null,
  };
}
