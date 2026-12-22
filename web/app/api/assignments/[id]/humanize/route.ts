import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { assignments, creditLedger, humanizeRuns } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { createHumanizeSession, humanizePassage } from "@/lib/ai-text";
import {
  applyDocInput,
  docInputSchema,
  openAssignment,
} from "@/lib/assignment-docs";
import { rewriteParagraphs } from "@/lib/editor/edit-doc";
import {
  docMarkdown,
  markdownToJson,
  withJson,
} from "@/lib/editor/markdown-doc";
import { isValidUuid } from "@/lib/utils";
import type { HumanizeResult } from "@/types/assignment";

type RouteCtx = { params: Promise<{ id: string }> };

// Passages rewritten at the same time, to stay under provider rate limits
const HUMANIZE_CONCURRENCY = 3;

const humanizeSchema = z.object({
  blockIds: z.array(z.string()).min(1).max(30),
  tone: z.string().default("university"),
  strength: z.enum(["quality", "balanced", "more_human"]).default("balanced"),
  keepCitations: z.boolean().default(true),
  doc: docInputSchema.optional(),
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

// Rewrites the selected flagged paragraphs with the configured humanizer (mock by default)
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

  const saved = await openAssignment(assignment);
  const currentDoc = parsed.data.doc
    ? applyDocInput(saved, parsed.data.doc)
    : saved;
  const targetSet = new Set(parsed.data.blockIds);
  const passages: Array<{
    blockId: string;
    original: string;
    rewritten: string;
    engine: string;
  }> = [];

  let lastEngine: string = "mock-humanize";
  // Blocks carry the same "p-N" ids the scan returned, so the right paragraphs get rewritten
  const targets = currentDoc.blocks.filter(
    (block) => targetSet.has(block.id) && block.text.trim().length > 0,
  );
  const results = new Map<(typeof targets)[number], HumanizeResult>();
  // One session per request, a few passages at a time
  const services = createHumanizeSession();
  const options = {
    tone: parsed.data.tone,
    strength: parsed.data.strength,
    keepCitations: parsed.data.keepCitations,
  };
  try {
    let next = 0;
    const worker = async () => {
      while (next < targets.length) {
        const block = targets[next++];
        results.set(
          block,
          await humanizePassage(block.text, options, services),
        );
      }
    };
    await Promise.all(
      Array.from(
        { length: Math.min(HUMANIZE_CONCURRENCY, targets.length) },
        worker,
      ),
    );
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

  for (const block of targets) {
    const result = results.get(block);
    if (!result) continue;
    lastEngine = result.engine;
    passages.push({
      blockId: block.id,
      original: block.text,
      rewritten: result.rewritten,
      engine: result.engine,
    });
  }

  const nextDoc = withJson(
    currentDoc,
    rewriteParagraphs(
      markdownToJson(docMarkdown(currentDoc)),
      new Map(passages.map((p) => [p.blockId, p.rewritten])),
    ),
  );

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
      provider: lastEngine.split("-")[0],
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
