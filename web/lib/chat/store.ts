import "server-only";
import { and, asc, desc, eq, isNotNull, or } from "drizzle-orm";
import type { UIMessage } from "ai";
import { db } from "@/drizzle";
import { chats, messages, models } from "@/drizzle/schema";
import {
  InsufficientCreditsError,
  reserveCredits,
  settleCredits,
  STALE_AFTER_MS,
  type Tx,
} from "@/lib/credits";
import type { UserPlan } from "@/lib/plans";
import type { ChatMessage, Thread } from "@/types/chat";
import type { ReasoningEffort } from "@/types/model";
import {
  buildHistory,
  contextPercent,
  textOf,
  titleFrom,
  type StoredMessage,
} from "./history";

const HISTORY_LIMIT = 100;

// An assistant row is saved before the model runs. It is a placeholder
// until credits_used is set, so every read below skips those rows.
const isFinished = or(
  eq(messages.role, "user"),
  isNotNull(messages.creditsUsed),
);

export async function listThreads(userId: string): Promise<Thread[]> {
  const rows = await db
    .select({ id: chats.id, title: chats.title, updatedAt: chats.updatedAt })
    .from(chats)
    .where(eq(chats.userId, userId))
    .orderBy(desc(chats.updatedAt))
    .limit(200);
  return rows.map((row) => ({
    ...row,
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function getChat(userId: string, chatId: string) {
  const [chat] = await db
    .select({ id: chats.id, title: chats.title, updatedAt: chats.updatedAt })
    .from(chats)
    .where(and(eq(chats.id, chatId), eq(chats.userId, userId)));
  return chat;
}

// Saved messages of a chat, oldest first
export async function getMessages(chatId: string): Promise<ChatMessage[]> {
  const rows = await db
    .select({
      id: messages.id,
      role: messages.role,
      parts: messages.parts,
      usedEffort: messages.reasoningEffort,
      creditsUsed: messages.creditsUsed,
      modelName: models.name,
    })
    .from(messages)
    .leftJoin(models, eq(models.id, messages.modelId))
    .where(and(eq(messages.chatId, chatId), isFinished))
    .orderBy(asc(messages.createdAt));

  let chars = 0;
  return rows.map((row) => {
    const parts = row.parts as UIMessage["parts"];
    chars += textOf(parts).length;
    if (row.role !== "assistant") return { id: row.id, role: row.role, parts };
    const effort = row.usedEffort as ReasoningEffort | null;
    return {
      id: row.id,
      role: row.role,
      parts,
      metadata: {
        modelName: row.modelName ?? undefined,
        requestedEffort: effort,
        usedEffort: effort,
        creditsUsed: row.creditsUsed ?? undefined,
        contextUsed: contextPercent(chars),
      },
    };
  });
}

type StartReply = {
  userId: string;
  plan: UserPlan;
  chatId: string;
  userMessage: { id: string; parts: { type: "text"; text: string }[] };
  replyId: string;
  modelId: string;
  effort: ReasoningEffort | null;
  reserve: number;
};

export type StartReplyResult =
  | { status: "started"; history: ReturnType<typeof buildHistory> }
  | { status: "not_found" | "already_answered" | "locked" | "no_credits" };

// Thrown instead of returned, so the transaction rolls back
class AlreadyAnsweredError extends Error {}

const isPlanRefusal = (error: unknown): boolean => {
  // Drizzle wraps the Postgres error, so the cause is checked too
  const { code, cause } = (error ?? {}) as { code?: unknown; cause?: unknown };
  return code === "42501" || (cause !== undefined && isPlanRefusal(cause));
};

async function addUserMessage(
  tx: Tx,
  chatId: string,
  message: StartReply["userMessage"],
  createdAt: Date,
) {
  const [added] = await tx
    .insert(messages)
    .values({ ...message, chatId, role: "user", createdAt })
    .onConflictDoNothing()
    .returning({ id: messages.id });
  // The id is taken by an older message
  if (!added) throw new AlreadyAnsweredError();
}

// Everything that must be true before money is spent, in one transaction:
// the chat is the user's, the plan allows the model, and credits are reserved.
export async function startReply(
  request: StartReply,
): Promise<StartReplyResult> {
  try {
    return await db.transaction(async (tx) => {
      const { userId, chatId, userMessage, replyId } = request;
      const now = new Date();

      // Creates the chat, or locks it if it is the user's. The lock makes
      // a second message in the same chat wait for this one.
      const [chat] = await tx
        .insert(chats)
        .values({
          id: chatId,
          userId,
          title: titleFrom(textOf(userMessage.parts)),
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: chats.id,
          set: { updatedAt: now },
          setWhere: eq(chats.userId, userId),
        })
        .returning({ id: chats.id });
      if (!chat) return { status: "not_found" };

      const rows = await tx
        .select({
          id: messages.id,
          role: messages.role,
          parts: messages.parts,
          creditsUsed: messages.creditsUsed,
          createdAt: messages.createdAt,
        })
        .from(messages)
        .where(eq(messages.chatId, chatId))
        .orderBy(desc(messages.createdAt))
        .limit(HISTORY_LIMIT);

      // Replies still being written, or left behind when the server stopped
      const unfinished = rows.filter(
        (row) => row.role === "assistant" && row.creditsUsed === null,
      );
      const staleBefore = now.getTime() - STALE_AFTER_MS;
      if (unfinished.some((row) => row.createdAt.getTime() > staleBefore)) {
        throw new AlreadyAnsweredError();
      }
      const finished = rows.filter((row) => !unfinished.includes(row));

      // A retry sends the same message again. That is fine as long as
      // it is still the last one in this chat.
      const isRetry = finished[0]?.id === userMessage.id;
      const history = isRetry
        ? finished
        : [{ role: "user" as const, parts: userMessage.parts }, ...finished];

      await Promise.all([
        ...unfinished.map((row) =>
          tx.delete(messages).where(eq(messages.id, row.id)),
        ),
        // The guard_message_model trigger checks the plan again here
        tx.insert(messages).values({
          id: replyId,
          chatId,
          role: "assistant",
          parts: [],
          modelId: request.modelId,
          reasoningEffort: request.effort,
          // One millisecond later, so the pair always sorts in order
          createdAt: new Date(now.getTime() + 1),
        }),
        isRetry ? null : addUserMessage(tx, chatId, userMessage, now),
      ]);

      // Last, because the ledger rows point at the reply row
      await reserveCredits(tx, {
        userId,
        plan: request.plan,
        requestId: replyId,
        messageId: replyId,
        amount: request.reserve,
        reason: "chat",
      });

      return {
        status: "started",
        history: buildHistory(history as StoredMessage[]),
      };
    });
  } catch (error) {
    // Each of these rolled the transaction back, so nothing was saved
    if (error instanceof InsufficientCreditsError) {
      return { status: "no_credits" };
    }
    if (error instanceof AlreadyAnsweredError) {
      return { status: "already_answered" };
    }
    if (isPlanRefusal(error)) return { status: "locked" };
    throw error;
  }
}

// Saves the finished reply and charges what it really cost
export async function finishReply(reply: {
  userId: string;
  replyId: string;
  parts: UIMessage["parts"];
  creditsUsed: number;
}) {
  await db.transaction(async (tx) => {
    await tx
      .update(messages)
      .set({ parts: reply.parts, creditsUsed: reply.creditsUsed })
      .where(eq(messages.id, reply.replyId));
    await settleCredits(tx, {
      userId: reply.userId,
      requestId: reply.replyId,
      messageId: reply.replyId,
      cost: reply.creditsUsed,
      reason: "chat",
    });
  });
}

// Removes the placeholder and gives every reserved credit back
export async function cancelReply(userId: string, replyId: string) {
  await db.transaction(async (tx) => {
    await settleCredits(tx, {
      userId,
      requestId: replyId,
      cost: 0,
      reason: "chat",
    });
    await tx.delete(messages).where(eq(messages.id, replyId));
  });
}

// Records the effort a reply really ran with, after a self-heal
export async function saveUsedEffort(
  replyId: string,
  effort: ReasoningEffort | null,
) {
  await db
    .update(messages)
    .set({ reasoningEffort: effort })
    .where(eq(messages.id, replyId));
}
