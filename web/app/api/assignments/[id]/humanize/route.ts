import type { JSONContent } from "@tiptap/react";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { assignments, creditLedger, humanizeRuns } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { humanizeWithSapling } from "@/lib/sapling";
import { applyRewrittenBlocksToTiptap } from "@/lib/tiptap-doc";
import { isValidUuid } from "@/lib/utils";
import type { AssignmentDoc } from "@/types/assignment";

type RouteCtx = { params: Promise<{ id: string }> };

const humanizeSchema = z.object({
  blockIds: z.array(z.string()).min(1).max(30),
  tone: z.string().default("university"),
  strength: z.enum(["quality", "balanced", "more_human"]).default("balanced"),
  keepCitations: z.boolean().default(true),
  doc: z.any().optional(),
});

const READABILITY_MAP: Record<
  string,
  "high_school" | "university" | "doctorate" | "journalist" | "marketing"
> = {
  academic: "university",
  university: "university",
  high_school: "high_school",
  doctorate: "doctorate",
  journalist: "journalist",
  marketing: "marketing",
};

// Rewrites selected flagged paragraphs via Sapling Humanizer REST API (with safe fallback)
export const POST = withSession<RouteCtx>(async (req, ctx, session) => {
  const { id } = await ctx.params;
  if (!isValidUuid(id)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Assignment not found" } },
      { status: 404 },
    );
  }
  const userId = session.user.id;

  const body = await req.json().catch(() => ({}));
  const parsed = humanizeSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid humanize options" } },
      { status: 400 },
    );
  }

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

  const currentDoc: AssignmentDoc =
    parsed.data.doc ?? (assignment.doc as AssignmentDoc);
  const targetSet = new Set(parsed.data.blockIds);
  const passages: Array<{
    blockId: string;
    original: string;
    rewritten: string;
    engine: string;
  }> = [];

  const updatedBlocks = [];
  let lastEngine = "sapling-humanize";
  let paraIdx = 0;

  try {
    for (const block of currentDoc.blocks ?? []) {
      const isPara = block.type === "paragraph";
      const syntheticId = isPara ? `p-${paraIdx}` : block.id;
      if (isPara) paraIdx += 1;

      if (
        (targetSet.has(block.id) || targetSet.has(syntheticId)) &&
        block.text.trim().length > 0
      ) {
        const result = await humanizeWithSapling(block.text, {
          tone: parsed.data.tone,
          strength: parsed.data.strength,
          keepCitations: parsed.data.keepCitations,
        });
        lastEngine = result.engine;
        passages.push({
          blockId: syntheticId,
          original: block.text,
          rewritten: result.rewritten,
          engine: result.engine,
        });
        updatedBlocks.push({
          ...block,
          id: syntheticId,
          text: result.rewritten,
        });
      } else {
        updatedBlocks.push(isPara ? { ...block, id: syntheticId } : block);
      }
    }
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Humanization failed. Please try again.";
    return Response.json(
      { error: { code: "HUMANIZE_FAILED", message } },
      { status: 502 },
    );
  }

  const rewrittenMap = new Map(passages.map((p) => [p.blockId, p.rewritten]));
  const nextTiptapJson = applyRewrittenBlocksToTiptap(
    currentDoc.tiptapJson as JSONContent | undefined,
    rewrittenMap,
    updatedBlocks,
  );
  const nextDoc: AssignmentDoc = {
    ...currentDoc,
    blocks: updatedBlocks,
    tiptapJson: nextTiptapJson as Record<string, unknown>,
  };

  await db
    .update(assignments)
    .set({ doc: nextDoc })
    .where(eq(assignments.id, assignment.id));

  const readability =
    READABILITY_MAP[parsed.data.tone.toLowerCase()] ?? "university";

  const [run] = await db
    .insert(humanizeRuns)
    .values({
      assignmentId: assignment.id,
      provider: lastEngine.startsWith("sapling") ? "sapling" : "openrouter",
      readability,
      purpose: "essay",
      strength: parsed.data.strength,
      zerogptModel: lastEngine,
      keepCitations: parsed.data.keepCitations,
      passages,
    })
    .returning();

  await db.insert(creditLedger).values({
    userId,
    delta: -Math.max(3, passages.length * 3),
    reason: "humanize",
    humanizeRunId: run.id,
  });

  return Response.json({
    runId: run.id,
    engine: lastEngine,
    passages,
    doc: nextDoc,
  });
});
