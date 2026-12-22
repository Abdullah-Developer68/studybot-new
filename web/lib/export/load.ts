import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/drizzle";
import { files, templateFields, templates, users } from "@/drizzle/schema";
import type { assignments } from "@/drizzle/schema";
import { docMarkdown, markdownToJson } from "@/lib/editor/markdown-doc";
import { loadImages } from "@/lib/document-images";
import { downloadUserFile } from "@/lib/storage";
import { templateUsableBy } from "@/lib/template-access";
import { buildFieldData } from "@/lib/template-docx";
import type { AssignmentDoc } from "@/types/assignment";
import type { DocumentLayout, PageStyle, TemplateLayout } from "@/types/layout";
import type {
  TemplateBody,
  TemplateFieldItem,
  TemplatePageSetup,
} from "@/types/template";
import { setupFromTemplate, styleOfSetup } from "./page-setup";
import type { ExportSource, ExportTemplate } from "./render";
import { styleOfTemplate } from "./style";

export function todayLabel(): string {
  return new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

async function fileBytes(ids: string[], userId?: string) {
  const out = new Map<string, Uint8Array>();
  if (!ids.length) return out;
  const rows = await db
    .select({ id: files.id, path: files.r2Key })
    .from(files)
    .where(
      userId
        ? and(inArray(files.id, ids), eq(files.userId, userId))
        : inArray(files.id, ids),
    );
  await Promise.all(
    rows.map(async (row) => out.set(row.id, await downloadUserFile(row.path))),
  );
  return out;
}

export type DocumentDetails = {
  title: string;
  course: string | null;
  // Values typed for this document; they win over what is known already
  values?: Record<string, unknown>;
};

type TemplateRow = typeof templates.$inferSelect;

export type LoadedTemplate = ExportTemplate & {
  name: string;
  row: TemplateRow;
};

// How documents look in a template. Uploads from before looks were saved are measured once.
export async function templateStyle(
  row: Pick<TemplateRow, "id" | "docxFileId" | "layout" | "pageSetup">,
): Promise<PageStyle> {
  const saved = row.layout as TemplateLayout | null;
  if (saved?.style) return saved.style;
  if (row.docxFileId) {
    try {
      const shell = (await fileBytes([row.docxFileId])).get(row.docxFileId);
      if (shell) {
        const style = await styleOfTemplate(shell);
        await db
          .update(templates)
          .set({
            layout: { ...saved, style },
            updatedAt: sql`${templates.updatedAt}`,
          })
          .where(eq(templates.id, row.id));
        return style;
      }
    } catch (err) {
      console.error(
        `[export] look of template ${row.id} could not be read:`,
        err,
      );
    }
  }
  return styleOfSetup(setupFromTemplate(row.pageSetup as TemplatePageSetup));
}

// Changes to a template that aren't saved yet
export type TemplateDraft = {
  markdown: string;
  pageSetup: TemplatePageSetup;
  fields: Array<Pick<TemplateFieldItem, "key" | "fillFrom">>;
};

// A template the user may use, with its file and the values for its fields
export async function loadTemplate(
  templateId: string,
  userId: string,
  details: DocumentDetails,
  draft?: TemplateDraft,
): Promise<LoadedTemplate | null> {
  const [tpl] = await db
    .select()
    .from(templates)
    .where(and(eq(templates.id, templateId), templateUsableBy(userId)))
    .limit(1);
  if (!tpl) return null;
  const [fields, [user], shells] = await Promise.all([
    draft?.fields ??
      db
        .select({ key: templateFields.key, fillFrom: templateFields.fillFrom })
        .from(templateFields)
        .where(eq(templateFields.templateId, tpl.id))
        .orderBy(asc(templateFields.position)),
    db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1),
    fileBytes(tpl.docxFileId ? [tpl.docxFileId] : []),
  ]);
  const typed = Object.fromEntries(
    Object.entries(details.values ?? {})
      .filter(([, v]) => typeof v === "string" && v.trim() !== "")
      .map(([k, v]) => [k, String(v)]),
  );
  const layout = tpl.layout as TemplateLayout | null;
  return {
    id: tpl.id,
    name: tpl.name,
    category: tpl.category,
    description: tpl.description,
    body: {
      ...(tpl.body as TemplateBody),
      ...(draft ? { markdown: draft.markdown } : {}),
    },
    pageSetup: draft?.pageSetup ?? (tpl.pageSetup as TemplatePageSetup),
    shell: (tpl.docxFileId && shells.get(tpl.docxFileId)) || null,
    addresses: layout?.images ?? {},
    row: tpl,
    data: buildFieldData(
      fields,
      {
        assignment_title: details.title,
        student_name: user?.name ?? "",
        course: details.course ?? "",
        instructor: typed.instructor ?? "",
        university: typed.university ?? "",
        due_date: typed.due_date ?? todayLabel(),
        custom: "",
      },
      typed,
    ),
  };
}

// The file an assignment was imported from
export async function loadSource(
  row: Pick<
    typeof assignments.$inferSelect,
    "sourceFileId" | "layoutFileId" | "layout" | "userId"
  >,
): Promise<ExportSource | null> {
  const layout = row.layout as DocumentLayout | null;
  if (!row.sourceFileId || !layout) return null;
  const ids = [row.sourceFileId, row.layoutFileId].filter(
    (id): id is string => !!id,
  );
  const bytes = await fileBytes(ids, row.userId);
  const source = bytes.get(row.sourceFileId);
  if (!source) return null;
  return {
    bytes: source,
    docx: (row.layoutFileId && bytes.get(row.layoutFileId)) || null,
    layout,
  };
}

export function loadDocImages(doc: AssignmentDoc, userId: string) {
  return loadImages(markdownToJson(docMarkdown(doc)), userId);
}
