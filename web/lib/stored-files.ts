import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/drizzle";
import { assignments, files, templates } from "@/drizzle/schema";
import { deleteUserFile } from "@/lib/storage";
import type { AssignmentDoc } from "@/types/assignment";
import type { DocumentLayout, TemplateLayout } from "@/types/layout";
import type { TemplateBody } from "@/types/template";

const FILE_ID = /\/api\/files\/([0-9a-f-]{36})/gi;

export function fileIdsIn(text: string): string[] {
  return Array.from(text.matchAll(FILE_ID), (m) => m[1].toLowerCase());
}

const idsOf = (addresses: Record<string, string> | undefined) =>
  fileIdsIn(Object.values(addresses ?? {}).join(" "));

// Files that belong to an assignment: the import, its Word copy and all pictures
export function assignmentFileIds(
  row: Pick<
    typeof assignments.$inferSelect,
    "doc" | "layout" | "sourceFileId" | "layoutFileId"
  >,
): string[] {
  const layout = row.layout as DocumentLayout | null;
  return [
    row.sourceFileId,
    row.layoutFileId,
    ...idsOf(layout?.images),
    ...idsOf(layout?.wordImages),
    ...fileIdsIn((row.doc as AssignmentDoc | null)?.markdown ?? ""),
  ].filter((id): id is string => !!id);
}

export function templateFileIds(
  row: Pick<
    typeof templates.$inferSelect,
    "body" | "layout" | "sourceFileId" | "docxFileId"
  >,
): string[] {
  return [
    row.sourceFileId,
    row.docxFileId,
    ...idsOf((row.layout as TemplateLayout | null)?.images),
    ...fileIdsIn((row.body as TemplateBody | null)?.markdown ?? ""),
  ].filter((id): id is string => !!id);
}

// Deletes files nothing uses any more. Pictures get copied between documents, so whatever
// another assignment or template still shows stays, and so do files attached to chats.
export async function releaseFiles(
  userId: string,
  ids: string[],
): Promise<void> {
  if (!ids.length) return;
  const [docs, owned] = await Promise.all([
    db
      .select({
        doc: assignments.doc,
        layout: assignments.layout,
        sourceFileId: assignments.sourceFileId,
        layoutFileId: assignments.layoutFileId,
      })
      .from(assignments)
      .where(eq(assignments.userId, userId)),
    db
      .select({
        body: templates.body,
        layout: templates.layout,
        sourceFileId: templates.sourceFileId,
        docxFileId: templates.docxFileId,
      })
      .from(templates)
      .where(eq(templates.userId, userId)),
  ]);
  const used = new Set([
    ...docs.flatMap(assignmentFileIds),
    ...owned.flatMap(templateFileIds),
  ]);
  const unused = [...new Set(ids)].filter((id) => !used.has(id));
  if (!unused.length) return;
  const removed = await db
    .delete(files)
    .where(
      and(
        inArray(files.id, unused),
        eq(files.userId, userId),
        isNull(files.messageId),
      ),
    )
    .returning({ path: files.r2Key });
  await Promise.all(removed.map((f) => deleteUserFile(f.path).catch(() => {})));
}
