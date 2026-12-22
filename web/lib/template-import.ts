import "server-only";
import type { JSONContent } from "@tiptap/core";
import { and, eq } from "drizzle-orm";
import { db } from "@/drizzle";
import { files, type templates } from "@/drizzle/schema";
import { loadImages } from "@/lib/document-images";
import { DOCX_TYPE, ImportError, importDocument } from "@/lib/document-import";
import { markdownToJson } from "@/lib/editor/markdown-doc";
import { styleOfTemplate } from "@/lib/export/style";
import { patchDocx } from "@/lib/layout/docx-patch";
import { readDocxSource } from "@/lib/layout/docx-source";
import { unitsOf } from "@/lib/layout/units";
import { fileKindFromKind } from "@/lib/file-kinds";
import { downloadUserFile, uploadUserFile } from "@/lib/storage";
import { inspectTemplate, templateToDocx } from "@/lib/template-docx";
import type { AttachmentKind } from "@/types/chat";
import type { TemplateLayout } from "@/types/layout";

// Reads an uploaded template: its text as Markdown, its Word shell, its fields and its look
export async function importTemplate(params: {
  userId: string;
  name: string;
  kind: AttachmentKind;
  bytes: Uint8Array;
}) {
  const { name, kind, bytes } = params;
  const imported = await importDocument(params);
  try {
    // Formats without a layout, such as spreadsheets and plain text, are turned into Word files
    const docx =
      imported.docx ?? (await templateToDocx(Buffer.from(bytes), kind));
    const [inspected, style] = await Promise.all([
      inspectTemplate(docx),
      styleOfTemplate(docx),
    ]);
    const layout: TemplateLayout = {
      style,
      images: imported.layout?.wordImages ?? imported.layout?.images ?? {},
    };
    let { sourceFileId } = imported;
    let docxFileId = imported.layoutFileId ?? sourceFileId;
    if (!sourceFileId) {
      const mediaType = fileKindFromKind(kind)?.mediaType ?? "text/plain";
      sourceFileId = await imported.keep({ name, kind, bytes, mediaType });
      docxFileId = await imported.keep({
        name: `${name.replace(/\.[^.]+$/, "") || "template"}.docx`,
        kind: "docx",
        bytes: docx,
        mediaType: DOCX_TYPE,
      });
    }
    return { ...imported, sourceFileId, docxFileId, inspected, layout };
  } catch (err) {
    await imported.undo();
    throw err;
  }
}

// Fields are chips in the editor and plain {{text}} in the Word file
function fieldsAsText(node: JSONContent): JSONContent {
  if (node.type === "templateField") {
    return { type: "text", text: `{{${node.attrs?.key}}}`, marks: node.marks };
  }
  return node.content
    ? { ...node, content: node.content.map(fieldsAsText) }
    : node;
}

// Writes the edited text of an uploaded template into its Word file. Whatever wasn't edited
// stays exactly as uploaded. Returns the columns that changed.
export async function rewriteTemplate(
  row: typeof templates.$inferSelect,
  markdown: string,
  userId: string,
): Promise<{
  docxFileId: string;
  layout: TemplateLayout;
  hasContentSlot: boolean;
} | null> {
  if (!row.docxFileId) return null;
  const [file] = await db
    .select({ path: files.r2Key, name: files.name })
    .from(files)
    .where(and(eq(files.id, row.docxFileId), eq(files.userId, userId)))
    .limit(1);
  if (!file) return null;
  const bytes = await downloadUserFile(file.path);
  const saved = row.layout as TemplateLayout | null;
  const content = fieldsAsText(
    markdownToJson(markdown, { templateFields: true }),
  );
  const docx = patchDocx({
    source: await readDocxSource(
      bytes,
      (key) => saved?.images?.[key] ?? `template:${key}`,
    ),
    bytes,
    content,
    images: await loadImages(content, userId),
  });
  const [inspected, style, reread] = await Promise.all([
    inspectTemplate(docx),
    styleOfTemplate(docx),
    pictureAddresses(docx, content),
  ]);
  const path = await uploadUserFile({
    userId,
    fileName: file.name,
    bytes: Buffer.from(docx),
    mediaType: DOCX_TYPE,
  });
  const [created] = await db
    .insert(files)
    .values({
      userId,
      kind: "docx",
      name: file.name,
      sizeBytes: docx.byteLength,
      r2Key: path,
      parseStatus: "ready",
    })
    .returning({ id: files.id });
  return {
    docxFileId: created.id,
    layout: { style, images: reread },
    hasContentSlot: inspected.hasContentSlot,
  };
}

// Pictures get new names when a file is written, so their addresses are matched by order
async function pictureAddresses(docx: Uint8Array, content: JSONContent) {
  const source = await readDocxSource(docx, (key) => key);
  const pictures = (doc: JSONContent) =>
    unitsOf(doc)
      .filter((u) => u.kind === "image")
      .map((u) => String(u.node.attrs?.src ?? ""));
  const wanted = pictures(content);
  const images: Record<string, string> = {};
  pictures(markdownToJson(source.markdown)).forEach((key, i) => {
    if (wanted[i]) images[key] = wanted[i];
  });
  return images;
}

export { ImportError };
