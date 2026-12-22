import { db } from "@/drizzle";
import { assignments } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { EMPTY_DOC, assignmentSummary } from "@/lib/assignment-docs";
import { ImportError, importDocument } from "@/lib/document-import";
import { markdownToJson, withMarkdown } from "@/lib/editor/markdown-doc";
import { fileKindFromName, MAX_DOCUMENT_BYTES } from "@/lib/file-kinds";
import { unitsOf } from "@/lib/layout/units";
import type { UnitLook } from "@/types/layout";

export const maxDuration = 300;

const refuse = (code: string, message: string, status = 400) =>
  Response.json({ error: { code, message } }, { status });

// The largest short line near the top is the title, whatever style it was written in
function titleOf(
  markdown: string,
  looks: UnitLook[],
  fileName: string,
): string {
  const lines = unitsOf(markdownToJson(markdown))
    .slice(0, 15)
    .map((unit, i) => ({
      text: unit.text.replace(/\s+/g, " ").trim(),
      isTitle: unit.kind === "heading" && unit.level === 1,
      isText: unit.kind === "heading" || unit.kind === "paragraph",
      size: looks[i]?.size ?? 0,
    }))
    .filter((l) => l.isText && l.text.length > 2 && l.text.length <= 160);
  const top = Math.max(0, ...lines.map((l) => l.size));
  const largest = lines.find((l) => l.size === top);
  const stands = largest && lines.some((l) => l.size && l.size < top * 0.9);
  const text = (stands ? largest : lines.find((l) => l.isTitle))?.text;
  const name = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();
  return text || name.slice(0, 200) || "Imported document";
}

// Opens an uploaded Word file or PDF for editing. The text becomes Markdown and the file is
// kept, so the export can hand back everything that wasn't edited exactly as it was.
export const POST = withSession(async (req, _ctx, session) => {
  const formData = await req.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File)) return refuse("BAD_REQUEST", "No file uploaded");
  const spec = fileKindFromName(file.name);
  if (!spec || (spec.category !== "document" && spec.category !== "pdf")) {
    return refuse(
      "UNSUPPORTED_TYPE",
      "Only documents and PDFs can be opened here",
    );
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    return refuse("TOO_LARGE", "Max file size is 10 MB");
  }

  const userId = session.user.id;
  let imported: Awaited<ReturnType<typeof importDocument>>;
  try {
    imported = await importDocument({
      userId,
      name: file.name,
      kind: spec.kind,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
  } catch (err) {
    if (err instanceof ImportError) return refuse("UNREADABLE", err.message);
    console.error(`[assignments/import] ${spec.kind} failed:`, err);
    return refuse(
      "PARSE_FAILED",
      "This file could not be read. It may be damaged or protected.",
    );
  }

  try {
    const doc = withMarkdown(EMPTY_DOC, imported.markdown);
    const [row] = await db
      .insert(assignments)
      .values({
        userId,
        title: titleOf(
          imported.markdown,
          imported.layout?.looks ?? [],
          file.name,
        ),
        course: null,
        fileFormat: spec.kind === "pdf" ? "pdf" : "docx",
        doc,
        sourceFileId: imported.sourceFileId,
        layoutFileId: imported.layoutFileId,
        layout: imported.layout,
        status: "draft",
      })
      .returning();
    return Response.json(
      { assignment: assignmentSummary(row, doc, null) },
      { status: 201 },
    );
  } catch (err) {
    await imported.undo();
    console.error("[assignments/import] saving failed:", err);
    return refuse(
      "SAVE_FAILED",
      "Could not save the document. Please try again.",
      500,
    );
  }
});
