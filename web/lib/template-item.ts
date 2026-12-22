import "server-only";
import { getColumns } from "drizzle-orm";
import { type templateFields, templates } from "@/drizzle/schema";
import { templateStyle } from "@/lib/export/load";
import type {
  TemplateBody,
  TemplateDetail,
  TemplateItem,
  TemplatePageSetup,
} from "@/types/template";

type TemplateRow = typeof templates.$inferSelect;
type FieldRow = typeof templateFields.$inferSelect;

// Everything but the saved page look, which lists don't need
const { layout: _layout, ...listed } = getColumns(templates);
export const templateColumns = listed;

// A template the way the app shows it
export function templateItem(
  row: Omit<TemplateRow, "layout" | "sourceFileId" | "starred">,
  fields: FieldRow[],
  own: { starred: boolean; isDefault: boolean },
): TemplateItem {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    description: row.description,
    category: row.category,
    body: row.body as TemplateBody,
    pageSetup: row.pageSetup as TemplatePageSetup,
    hasFile: !!row.docxFileId,
    ...own,
    usageCount: row.usageCount,
    fields: [...fields]
      .sort((a, b) => a.position - b.position)
      .map(({ id, key, label, fillFrom, required, position }) => ({
        id,
        key,
        label,
        fillFrom,
        required,
        position,
      })),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// The same with the look of its pages, for the template editor
export async function templateDetail(
  row: TemplateRow,
  fields: FieldRow[],
  own: { starred: boolean; isDefault: boolean },
): Promise<TemplateDetail> {
  return {
    ...templateItem(row, fields, own),
    pageStyle: row.docxFileId ? await templateStyle(row) : null,
  };
}
