import { and, eq } from "drizzle-orm";
import { db } from "@/drizzle";
import { assignments } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { exportAssignmentToDocx, exportAssignmentToPdf } from "@/lib/document";
import { isValidUuid } from "@/lib/utils";
import type { AssignmentDoc } from "@/types/assignment";

type RouteCtx = { params: Promise<{ id: string }> };

function sanitizeFilename(name: string) {
  return (
    name
      .replace(/[^a-zA-Z0-9-_ ]+/g, "")
      .trim()
      .replace(/\s+/g, "-") || "assignment"
  );
}

export const GET = withSession<RouteCtx>(async (req, ctx, session) => {
  const { id } = await ctx.params;
  if (!isValidUuid(id)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Assignment not found" } },
      { status: 404 },
    );
  }
  const format =
    req.nextUrl.searchParams.get("format") === "pdf" ? "pdf" : "docx";

  const [assignment] = await db
    .select()
    .from(assignments)
    .where(and(eq(assignments.id, id), eq(assignments.userId, session.user.id)))
    .limit(1);

  if (!assignment) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Assignment not found" } },
      { status: 404 },
    );
  }

  const doc = assignment.doc as AssignmentDoc;
  const filename = sanitizeFilename(assignment.title);

  try {
    if (format === "pdf") {
      const buffer = await exportAssignmentToPdf(assignment.title, doc);
      return new Response(new Uint8Array(buffer), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}.pdf"`,
        },
      });
    }

    const buffer = await exportAssignmentToDocx(assignment.title, doc);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${filename}.docx"`,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Export failed";
    return Response.json(
      { error: { code: "EXPORT_FAILED", message } },
      { status: 500 },
    );
  }
});
