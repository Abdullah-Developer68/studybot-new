import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { chats, messages } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { isValidUuid } from "@/lib/utils";

type RouteCtx = { params: Promise<{ messageId: string }> };

const feedbackSchema = z.object({
  feedback: z.union([z.literal(1), z.literal(-1), z.null()]),
});

export const PATCH = withSession<RouteCtx>(async (req, ctx, session) => {
  const { messageId } = await ctx.params;
  if (!isValidUuid(messageId)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Message not found" } },
      { status: 404 },
    );
  }
  const body = await req.json().catch(() => ({}));
  const parsed = feedbackSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid feedback value" } },
      { status: 400 },
    );
  }

  const [msg] = await db
    .select({ id: messages.id, chatId: messages.chatId })
    .from(messages)
    .where(eq(messages.id, messageId))
    .limit(1);

  if (!msg) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Message not found" } },
      { status: 404 },
    );
  }

  const [chat] = await db
    .select({ id: chats.id })
    .from(chats)
    .where(and(eq(chats.id, msg.chatId), eq(chats.userId, session.user.id)))
    .limit(1);

  if (!chat) {
    return Response.json(
      { error: { code: "FORBIDDEN", message: "Not allowed" } },
      { status: 403 },
    );
  }

  await db
    .update(messages)
    .set({ feedback: parsed.data.feedback })
    .where(eq(messages.id, messageId));

  return Response.json({ id: messageId, feedback: parsed.data.feedback });
});
