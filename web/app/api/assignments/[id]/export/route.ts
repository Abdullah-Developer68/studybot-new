import { and, eq } from "drizzle-orm";
import { db } from "@/drizzle";
import { assignments } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { openAssignment } from "@/lib/assignment-docs";
import { loadDocImages, loadSource, loadTemplate } from "@/lib/export/load";
import { renderExport } from "@/lib/export/render";
import { fileResponse } from "@/lib/export/response";
import { isValidUuid } from "@/lib/utils";

type RouteCtx = { params: Promise<{ id: string }> };

export const maxDuration = 120;

const notFound = (message: string) =>
  Response.json({ error: { code: "NOT_FOUND", message } }, { status: 404 });

// Downloads an assignment as PDF or Word. `template` picks another template than its own,
// "none" exports without one, and `inline` is for the preview.
export const GET = withSession<RouteCtx>(async (req, ctx, session) => {
  const { id } = await ctx.params;
  if (!isValidUuid(id)) return notFound("Assignment not found");
  const query = req.nextUrl.searchParams;
  const format = query.get("format") === "pdf" ? "pdf" : "docx";
  const userId = session.user.id;

  const [assignment] = await db
    .select()
    .from(assignments)
    .where(and(eq(assignments.id, id), eq(assignments.userId, userId)))
    .limit(1);
  if (!assignment) return notFound("Assignment not found");

  const asked = query.get("template");
  if (asked && asked !== "none" && !isValidUuid(asked)) {
    return notFound("Template not found");
  }
  const templateId =
    asked === "none" ? null : (asked ?? assignment.templateId ?? null);
  const details = {
    title: assignment.title,
    course: assignment.course,
    values: (assignment.fieldValues ?? {}) as Record<string, unknown>,
  };

  try {
    const doc = await openAssignment(assignment);
    const [template, madeWith, source, images] = await Promise.all([
      templateId ? loadTemplate(templateId, userId, details) : null,
      assignment.templateId && assignment.templateId !== templateId
        ? loadTemplate(assignment.templateId, userId, details)
        : null,
      templateId ? null : loadSource(assignment),
      loadDocImages(doc, userId),
    ]);
    if (asked && templateId && !template) return notFound("Template not found");
    const bytes = await renderExport({
      title: assignment.title,
      doc,
      template,
      madeWith,
      source,
      images,
      format,
    });
    return fileResponse(bytes, assignment.title, format, query.has("inline"));
  } catch (err) {
    console.error(`[assignments/export] ${id} failed:`, err);
    return Response.json(
      {
        error: {
          code: "EXPORT_FAILED",
          message: "The file could not be created. Please try again.",
        },
      },
      { status: 500 },
    );
  }
});
