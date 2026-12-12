import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { aiScans, assignments, templates } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { countDocWords } from "@/lib/document";
import { isValidUuid } from "@/lib/utils";
import type {
  AiScanResult,
  AssignmentDoc,
  ParagraphScanResult,
  SentenceScore,
} from "@/types/assignment";

type RouteCtx = { params: Promise<{ id: string }> };

const patchAssignmentSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  course: z.string().trim().max(40).nullable().optional(),
  status: z.enum(["draft", "in_progress", "submitted"]).optional(),
  wordTarget: z.number().int().min(100).max(50000).nullable().optional(),
  templateId: z.string().uuid().nullable().optional(),
  doc: z.any().optional(),
  fieldValues: z.record(z.string(), z.string()).optional(),
});

function buildParagraphBreakdown(
  doc: AssignmentDoc,
  sentences: SentenceScore[],
  overallAiPct: number,
): ParagraphScanResult[] {
  const paras = (doc.blocks ?? []).filter(
    (b) => b.type === "paragraph" && b.text.trim().length > 0,
  );
  return paras.map((block, idx) => {
    const matched = sentences.filter((s) =>
      block.text.includes(s.sentence.trim()),
    );
    const pct =
      matched.length > 0
        ? Math.round(
            matched.reduce((acc, s) => acc + s.score, 0) / matched.length,
          )
        : Math.round(overallAiPct);
    const level: "ai" | "mixed" | "human" =
      pct >= 65 ? "ai" : pct >= 35 ? "mixed" : "human";
    const preview =
      matched.sort((a, b) => b.score - a.score)[0]?.sentence ??
      block.text.slice(0, 140);
    return {
      blockId: `p-${idx}`,
      index: idx + 1,
      preview,
      aiPct: pct,
      level,
    };
  });
}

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

  const [tplRow, scanRows] = await Promise.all([
    row.templateId
      ? db
          .select({ name: templates.name })
          .from(templates)
          .where(eq(templates.id, row.templateId))
          .limit(1)
          .then((r) => r[0] ?? null)
      : Promise.resolve(null),
    db
      .select()
      .from(aiScans)
      .where(eq(aiScans.assignmentId, row.id))
      .orderBy(desc(aiScans.createdAt))
      .limit(2),
  ]);

  const doc = row.doc as AssignmentDoc;
  const latest = scanRows[0] ?? null;
  const prev = scanRows[1] ?? null;

  const latestScan: AiScanResult | null = latest
    ? {
        id: latest.id,
        provider: latest.provider,
        aiPct: Math.round(latest.aiPct),
        mixedPct: Math.round(latest.mixedPct),
        humanPct: Math.round(latest.humanPct),
        verdict: latest.verdict,
        previousAiPct: prev ? Math.round(prev.aiPct) : null,
        textWords: latest.textWords,
        aiWords: latest.aiWords,
        feedback: latest.feedback,
        flaggedSentences: (latest.flaggedSentences as SentenceScore[]) ?? [],
        sentences: (latest.sentences as SentenceScore[]) ?? [],
        paragraphs: buildParagraphBreakdown(
          doc,
          (latest.sentences as SentenceScore[]) ?? [],
          latest.aiPct,
        ),
        createdAt: latest.createdAt.toISOString(),
      }
    : null;

  return Response.json({
    assignment: {
      id: row.id,
      chatId: row.chatId,
      title: row.title,
      course: row.course,
      templateId: row.templateId,
      templateName: tplRow?.name ?? null,
      fileFormat: row.fileFormat,
      status: row.status,
      aiScore: row.aiScore,
      wordCount: countDocWords(doc),
      wordTarget: row.wordTarget,
      doc,
      fieldValues: (row.fieldValues as Record<string, string>) ?? {},
      latestScan,
      previousScanAiPct: prev ? Math.round(prev.aiPct) : null,
      updatedAt: row.updatedAt.toISOString(),
    },
  });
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

  const updateData: Partial<typeof assignments.$inferInsert> = {};
  if (parsed.data.title !== undefined) updateData.title = parsed.data.title;
  if (parsed.data.course !== undefined) updateData.course = parsed.data.course;
  if (parsed.data.status !== undefined) updateData.status = parsed.data.status;
  if (parsed.data.wordTarget !== undefined)
    updateData.wordTarget = parsed.data.wordTarget;
  if (parsed.data.templateId !== undefined)
    updateData.templateId = parsed.data.templateId;
  if (parsed.data.doc !== undefined) updateData.doc = parsed.data.doc;
  if (parsed.data.fieldValues !== undefined)
    updateData.fieldValues = parsed.data.fieldValues;

  if (Object.keys(updateData).length === 0) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "No fields to update" } },
      { status: 400 },
    );
  }

  const [updated] = await db
    .update(assignments)
    .set(updateData)
    .where(and(eq(assignments.id, id), eq(assignments.userId, session.user.id)))
    .returning();

  if (!updated) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Assignment not found" } },
      { status: 404 },
    );
  }

  return Response.json({
    assignment: {
      id: updated.id,
      title: updated.title,
      course: updated.course,
      status: updated.status,
      aiScore: updated.aiScore,
      wordCount: countDocWords(updated.doc as AssignmentDoc),
      wordTarget: updated.wordTarget,
      updatedAt: updated.updatedAt.toISOString(),
    },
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
    .returning({ id: assignments.id });

  if (deleted.length === 0) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Assignment not found" } },
      { status: 404 },
    );
  }
  return Response.json({ deletedId: id });
});
