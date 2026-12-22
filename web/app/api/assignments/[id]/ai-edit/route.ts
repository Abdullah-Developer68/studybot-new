import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { assignments, creditLedger } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import {
  applyDocInput,
  docInputSchema,
  openAssignment,
} from "@/lib/assignment-docs";
import {
  cleanModelMarkdown,
  keepLayout,
  paragraphById,
  replaceParagraph,
  toModelText,
} from "@/lib/editor/edit-doc";
import {
  docMarkdown,
  jsonToMarkdown,
  markdownToJson,
  withJson,
} from "@/lib/editor/markdown-doc";
import { DEFAULT_MODEL_ID, generateTextWithFallback } from "@/lib/openrouter";
import { isValidUuid } from "@/lib/utils";
import type { AssignmentDoc } from "@/types/assignment";

type RouteCtx = { params: Promise<{ id: string }> };

const aiEditSchema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  scope: z.enum(["document", "block"]),
  blockId: z.string().optional(),
  modelId: z.string().optional(),
  doc: docInputSchema.optional(),
});

export const maxDuration = 300;

// Instructions that mean a picture or page break may go
const REMOVES = /\b(remove|delete|drop|without|get rid of|take out)\b/i;

const EDITOR_ROLE =
  "You are an academic writing assistant. The text is Markdown. Lines such as [[picture-1]], [[page-break-2]] or [[object-3]] stand for things you can't see: keep each one on its own line where it belongs.";

// Changes one paragraph (blockId) or the whole document as asked
async function editDoc(
  doc: AssignmentDoc,
  options: { prompt: string; modelId: string; blockId?: string },
): Promise<AssignmentDoc | null> {
  const json = markdownToJson(docMarkdown(doc));
  const { prompt, modelId, blockId } = options;
  if (blockId) {
    const target = paragraphById(json, blockId);
    if (!target) return null;
    const { text, restore } = toModelText(
      jsonToMarkdown({ type: "doc", content: [target] }),
    );
    const answer = await generateTextWithFallback({
      modelId,
      system: `${EDITOR_ROLE} Edit ONLY the given paragraph according to the student's instruction. Return ONLY the revised paragraph with no extra commentary.`,
      prompt: `Instruction: ${prompt}\n\nParagraph:\n${text}`,
      maxOutputTokens: 2000,
      complete: true,
    });
    const nodes =
      markdownToJson(restore(cleanModelMarkdown(answer))).content ?? [];
    const edited = keepLayout(
      { type: "doc", content: [target] },
      { type: "doc", content: nodes },
      true,
    );
    return withJson(doc, replaceParagraph(json, blockId, edited.content ?? []));
  }
  const { text, restore } = toModelText(docMarkdown(doc));
  const answer = await generateTextWithFallback({
    modelId,
    system: `${EDITOR_ROLE} Revise or expand the assignment according to the student's instruction. Use # for the title, ## and ### for headings, - and 1. for lists, | tables | and normal paragraphs. Return ONLY the complete updated document, without commentary and without leaving parts out.`,
    prompt: `Instruction: ${prompt}\n\nCurrent document:\n${text}`,
    // Room for the whole document again and more
    maxOutputTokens: Math.min(24_000, Math.ceil(text.length / 2.5) + 3000),
    timeoutMs: 100_000,
    complete: true,
  });
  const edited = markdownToJson(restore(cleanModelMarkdown(answer)));
  return withJson(doc, keepLayout(json, edited, !REMOVES.test(prompt)));
}

// Edits one selected paragraph or the whole assignment via OpenRouter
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
  const parsed = aiEditSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid edit request" } },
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

  const { prompt, scope, blockId, modelId = DEFAULT_MODEL_ID } = parsed.data;
  const saved = await openAssignment(assignment);
  const current = parsed.data.doc
    ? applyDocInput(saved, parsed.data.doc)
    : saved;

  let nextDoc: AssignmentDoc | null;
  try {
    nextDoc = await editDoc(current, {
      prompt,
      modelId,
      blockId: scope === "block" ? (blockId ?? "p-0") : undefined,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "AI edit failed. Please try again.";
    return Response.json(
      { error: { code: "AI_EDIT_FAILED", message } },
      { status: 502 },
    );
  }
  if (!nextDoc) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Selected paragraph not found" } },
      { status: 404 },
    );
  }

  await db
    .update(assignments)
    .set({ doc: nextDoc })
    .where(eq(assignments.id, assignment.id));

  await db.insert(creditLedger).values({
    userId,
    delta: -2,
    reason: "chat",
  });

  return Response.json({ doc: nextDoc });
});
