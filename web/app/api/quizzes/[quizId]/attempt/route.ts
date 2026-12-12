import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { quizAttempts, quizQuestions } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";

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
  const body = await req.json().catch(() => ({}));
  const parsed = attemptSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid quiz attempt" } },
      { status: 400 },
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
