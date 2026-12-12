import { and, desc, eq } from "drizzle-orm";
import { db } from "@/drizzle";
import { aiScans, assignments, creditLedger } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { detectAiWithSapling } from "@/lib/sapling";
import { isValidUuid } from "@/lib/utils";
import type { AssignmentDoc } from "@/types/assignment";

type RouteCtx = { params: Promise<{ id: string }> };

// Runs live Sapling AI Detector REST API against the assignment document
export const POST = withSession<RouteCtx>(async (req, ctx, session) => {
  const { id } = await ctx.params;
  if (!isValidUuid(id)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Assignment not found" } },
      { status: 404 },
    );
  }
  const userId = session.user.id;

  const [assignment] = await db
    .select()
    .from(assignments)
    .where(and(eq(assignments.id, id), eq(assignments.userId, userId)))
    .limit(1);

  if (!assignment) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Assignment not found" } },
      { status: 404 },
    );
  }

  // Allow client to pass latest unsaved doc so scan always reflects current editor text
  const body = await req.json().catch(() => ({}));
  const doc =
    (body?.doc as AssignmentDoc | undefined) ??
    (assignment.doc as AssignmentDoc);

  if (body?.doc) {
    await db
      .update(assignments)
      .set({ doc })
      .where(eq(assignments.id, assignment.id));
  }

  const [prevScan] = await db
    .select({ aiPct: aiScans.aiPct })
    .from(aiScans)
    .where(eq(aiScans.assignmentId, assignment.id))
    .orderBy(desc(aiScans.createdAt))
    .limit(1);

  try {
    const result = await detectAiWithSapling(doc.blocks ?? []);

    const [saved] = await db
      .insert(aiScans)
      .values({
        assignmentId: assignment.id,
        provider: result.provider,
        aiPct: result.aiPct,
        mixedPct: result.mixedPct,
        humanPct: result.humanPct,
        verdict: result.verdict,
        textWords: result.textWords,
        aiWords: result.aiWords,
        feedback: result.feedback,
        flaggedSentences: result.flaggedSentences,
        sentences: result.sentences,
      })
      .returning();

    await db
      .update(assignments)
      .set({ aiScore: Math.round(result.aiPct) })
      .where(eq(assignments.id, assignment.id));

    await db.insert(creditLedger).values({
      userId,
      delta: -2,
      reason: "scan",
      scanId: saved.id,
    });

    return Response.json({
      scan: {
        id: saved.id,
        provider: result.provider,
        aiPct: result.aiPct,
        mixedPct: result.mixedPct,
        humanPct: result.humanPct,
        verdict: result.verdict,
        previousAiPct: prevScan ? Math.round(prevScan.aiPct) : null,
        textWords: result.textWords,
        aiWords: result.aiWords,
        feedback: result.feedback,
        flaggedSentences: result.flaggedSentences,
        sentences: result.sentences,
        paragraphs: result.paragraphs,
        createdAt: saved.createdAt.toISOString(),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "AI scan failed";
    return Response.json(
      { error: { code: "SCAN_FAILED", message } },
      { status: 502 },
    );
  }
});
