import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { assignments } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import {
  applyDocInput,
  assignmentDetail,
  assignmentSummary,
  changeTemplate,
  docInputSchema,
  openAssignment,
} from "@/lib/assignment-docs";
import { assignmentFileIds, releaseFiles } from "@/lib/stored-files";
import { isValidUuid } from "@/lib/utils";
import type { AssignmentDoc } from "@/types/assignment";

type RouteCtx = { params: Promise<{ id: string }> };

const patchAssignmentSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  course: z.string().trim().max(40).nullable().optional(),
  status: z.enum(["draft", "in_progress", "submitted"]).optional(),
  wordTarget: z.number().int().min(100).max(50000).nullable().optional(),
  templateId: z.string().uuid().nullable().optional(),
  doc: docInputSchema.optional(),
  fieldValues: z.record(z.string(), z.string()).optional(),
});

export const GET = withSession<RouteCtx>(async (_req, ctx, session) => {
  const { id } = await ctx.params;
  if (!isValidUuid(id)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Assignment not found" } },
      { status: 404 },
    );
  }
  const [row] = await db
    .select()
    .from(assignments)
    .where(and(eq(assignments.id, id), eq(assignments.userId, session.user.id)))
    .limit(1);

  if (!row) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Assignment not found" } },
      { status: 404 },
    );
  }

  return Response.json({ assignment: await assignmentDetail(row) });
});

export const PATCH = withSession<RouteCtx>(async (req, ctx, session) => {
  const { id } = await ctx.params;
  if (!isValidUuid(id)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Assignment not found" } },
      { status: 404 },
    );
  }
  const body = await req.json().catch(() => ({}));
  const parsed = patchAssignmentSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid assignment update" } },
      { status: 400 },
    );
  }

  const { templateId, doc, ...fields } = parsed.data;
  if (Object.keys(parsed.data).length === 0) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "No fields to update" } },
      { status: 400 },
    );
  }

  const mine = and(
    eq(assignments.id, id),
    eq(assignments.userId, session.user.id),
  );
  const [row] = await db.select().from(assignments).where(mine).limit(1);
  if (!row) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Assignment not found" } },
      { status: 404 },
    );
  }

  const updateData: Partial<typeof assignments.$inferInsert> = { ...fields };
  if (doc) updateData.doc = applyDocInput(await openAssignment(row), doc);
  const switches = templateId !== undefined && templateId !== row.templateId;
  if (switches) {
    const changed = await changeTemplate(
      { ...row, ...fields },
      (updateData.doc as AssignmentDoc) ?? (await openAssignment(row)),
      templateId,
    );
    if (!changed) {
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Template not found" } },
        { status: 404 },
      );
    }
    Object.assign(updateData, changed);
  }

  const [updated] = await db
    .update(assignments)
    .set(updateData)
    .where(mine)
    .returning();
  if (!updated) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Assignment not found" } },
      { status: 404 },
    );
  }

  // Another template changes the page too, so the editor gets everything again
  if (switches)
    return Response.json({ assignment: await assignmentDetail(updated) });
  return Response.json({
    assignment: assignmentSummary(updated, updated.doc as AssignmentDoc, null),
  });
});

export const DELETE = withSession<RouteCtx>(async (_req, ctx, session) => {
  const { id } = await ctx.params;
  if (!isValidUuid(id)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Assignment not found" } },
      { status: 404 },
    );
  }
  const deleted = await db
    .delete(assignments)
    .where(and(eq(assignments.id, id), eq(assignments.userId, session.user.id)))
    .returning();

  if (deleted.length === 0) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Assignment not found" } },
      { status: 404 },
    );
  }
  // The imported file and pictures go with it
  await releaseFiles(session.user.id, assignmentFileIds(deleted[0])).catch(
    (err) => {
      console.error(`[assignments] files of ${id} were not removed:`, err);
    },
  );
  return Response.json({ deletedId: id });
});
