import type { JSONContent } from "@tiptap/react";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { assignments, creditLedger } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { docToPlainText, markdownToBlocks } from "@/lib/document";
import {
  DEFAULT_FREE_MODEL_ID,
  generateTextWithFallback,
} from "@/lib/openrouter";
import {
  applyRewrittenBlocksToTiptap,
  blocksToTiptapJson,
} from "@/lib/tiptap-doc";
import { isValidUuid } from "@/lib/utils";
import type { AssignmentDoc } from "@/types/assignment";

type RouteCtx = { params: Promise<{ id: string }> };

const aiEditSchema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  scope: z.enum(["document", "block"]),
  blockId: z.string().optional(),
  modelId: z.string().optional(),
  doc: z.any().optional(),
});

// Edits either one selected block or the entire assignment document via OpenRouter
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

  const currentDoc: AssignmentDoc =
    parsed.data.doc ?? (assignment.doc as AssignmentDoc);
  const modelId = parsed.data.modelId ?? DEFAULT_FREE_MODEL_ID;

  let nextDoc: AssignmentDoc = currentDoc;

  try {
    if (parsed.data.scope === "block" && parsed.data.blockId) {
      const blocks = currentDoc.blocks ?? [];
      const target =
        blocks.find((b) => b.id === parsed.data.blockId) ??
        blocks.find((b) => b.type === "paragraph");
      if (!target) {
        return Response.json(
          {
            error: {
              code: "NOT_FOUND",
              message: "Selected paragraph not found",
            },
          },
          { status: 404 },
        );
      }

      const edited = await generateTextWithFallback({
        modelId,
        system:
          "You are an academic writing assistant. Edit ONLY the given paragraph according to the student's instruction. Return ONLY the revised paragraph text with no extra commentary.",
        prompt: `Instruction: ${parsed.data.prompt}\n\nParagraph:\n${target.text}`,
        maxOutputTokens: 1200,
      });

      const updatedBlocks = blocks.map((b) =>
        b.id === target.id ? { ...b, text: edited.trim() } : b,
      );
      const nextTiptapJson = applyRewrittenBlocksToTiptap(
        currentDoc.tiptapJson as JSONContent | undefined,
        new Map([[target.id, edited.trim()]]),
        updatedBlocks,
      );
      nextDoc = {
        ...currentDoc,
        blocks: updatedBlocks,
        tiptapJson: nextTiptapJson as Record<string, unknown>,
      };
    } else {
      const plain = docToPlainText(currentDoc);
      const editedMd = await generateTextWithFallback({
        modelId,
        system:
          "You are an academic writing assistant. Revise or expand the assignment according to the student's instruction. Use simple Markdown (# Title, ## Headings, normal paragraphs). Return ONLY the updated document markdown.",
        prompt: `Instruction: ${parsed.data.prompt}\n\nCurrent document:\n${plain}`,
        maxOutputTokens: 2048,
      });

      const newBlocks = markdownToBlocks(editedMd);
      nextDoc = {
        ...currentDoc,
        blocks: newBlocks,
        tiptapJson: blocksToTiptapJson(newBlocks) as Record<string, unknown>,
      };
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "AI edit failed. Please try again.";
    return Response.json(
      { error: { code: "AI_EDIT_FAILED", message } },
      { status: 502 },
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
