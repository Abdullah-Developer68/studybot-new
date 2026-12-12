import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import {
  chats,
  messages,
  quizAttempts,
  quizQuestions,
  quizzes,
} from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { isValidUuid } from "@/lib/utils";

type RouteCtx = { params: Promise<{ quizId: string }> };

const attemptSchema = z.object({
  answers: z.record(
    z.string(),
    z.object({
      selectedIndex: z.number().int().min(0).max(10).optional(),
      revealed: z.boolean().optional(),
    }),
  ),
});

export const POST = withSession<RouteCtx>(async (req, ctx, session) => {
  const { quizId } = await ctx.params;
  if (!isValidUuid(quizId)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Quiz not found" } },
      { status: 404 },
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = attemptSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid quiz attempt" } },
      { status: 400 },
    );
  }

  // Verify the quiz exists and belongs to a chat owned by the signed-in user
  const [quizOwner] = await db
    .select({ id: quizzes.id })
    .from(quizzes)
    .innerJoin(messages, eq(quizzes.messageId, messages.id))
    .innerJoin(chats, eq(messages.chatId, chats.id))
    .where(and(eq(quizzes.id, quizId), eq(chats.userId, session.user.id)))
    .limit(1);

  if (!quizOwner) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Quiz not found" } },
      { status: 404 },
    );
  }

  const questions = await db
    .select({ id: quizQuestions.id, correctIndex: quizQuestions.correctIndex })
    .from(quizQuestions)
    .where(eq(quizQuestions.quizId, quizId));

  let correctCount = 0;
  for (const q of questions) {
    const ans = parsed.data.answers[q.id];
    if (ans && !ans.revealed && ans.selectedIndex === q.correctIndex) {
      correctCount += 1;
    }
  }

  await db
    .insert(quizAttempts)
    .values({
      quizId,
      userId: session.user.id,
      answers: parsed.data.answers,
      correctCount,
    })
    .onConflictDoUpdate({
      target: [quizAttempts.quizId, quizAttempts.userId],
      set: {
        answers: parsed.data.answers,
        correctCount,
        updatedAt: new Date(),
      },
    });

  return Response.json({ quizId, correctCount, answers: parsed.data.answers });
});
