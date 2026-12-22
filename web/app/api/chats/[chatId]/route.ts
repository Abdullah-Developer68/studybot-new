import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import {
  chats,
  files,
  messages,
  models,
  quizAttempts,
  quizQuestions,
  quizzes,
  skills,
} from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { listAssignments } from "@/lib/assignment-list";
import { requestOf } from "@/lib/chat-messages";
import { isValidUuid } from "@/lib/utils";
import { describeFile } from "@/lib/file-kinds";
import type { AttachmentKind, Message, QuizData } from "@/types/chat";

type RouteCtx = { params: Promise<{ chatId: string }> };

type StoredPart = {
  type: string;
  text?: string;
  title?: string;
  url?: string;
  templateName?: string;
  assignmentId?: string;
  isCutOff?: boolean;
};

const partsOf = (parts: unknown) =>
  Array.isArray(parts) ? (parts as StoredPart[]) : [];

const patchChatSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  course: z.string().trim().max(40).nullable().optional(),
  pinned: z.boolean().optional(),
});

export const GET = withSession<RouteCtx>(async (_req, ctx, session) => {
  const { chatId } = await ctx.params;
  if (!isValidUuid(chatId)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Chat not found" } },
      { status: 404 },
    );
  }

  const [chat] = await db
    .select()
    .from(chats)
    .where(and(eq(chats.id, chatId), eq(chats.userId, session.user.id)))
    .limit(1);

  if (!chat) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Chat not found" } },
      { status: 404 },
    );
  }

  const msgRows = await db
    .select()
    .from(messages)
    .where(eq(messages.chatId, chat.id))
    .orderBy(asc(messages.createdAt));

  const msgIds = msgRows.map((m) => m.id);
  const assignmentIds = msgRows.flatMap((m) =>
    partsOf(m.parts).flatMap((p) => p.assignmentId ?? []),
  );
  const [fileRows, quizRows, modelRows, skillRows, written] = await Promise.all(
    [
      msgIds.length > 0
        ? db.select().from(files).where(inArray(files.messageId, msgIds))
        : Promise.resolve([]),
      msgIds.length > 0
        ? db.select().from(quizzes).where(inArray(quizzes.messageId, msgIds))
        : Promise.resolve([]),
      db.select({ id: models.id, name: models.name }).from(models),
      db
        .select({ id: skills.id, name: skills.name, command: skills.command })
        .from(skills)
        .where(eq(skills.userId, session.user.id)),
      listAssignments(session.user.id, assignmentIds),
    ],
  );

  const quizIds = quizRows.map((q) => q.id);
  const [questionRows, attemptRows] =
    quizIds.length > 0
      ? await Promise.all([
          db
            .select()
            .from(quizQuestions)
            .where(inArray(quizQuestions.quizId, quizIds))
            .orderBy(asc(quizQuestions.position)),
          db
            .select()
            .from(quizAttempts)
            .where(
              and(
                inArray(quizAttempts.quizId, quizIds),
                eq(quizAttempts.userId, session.user.id),
              ),
            ),
        ])
      : [[], []];

  const modelNameById = new Map(modelRows.map((m) => [m.id, m.name]));
  const skillById = new Map(skillRows.map((s) => [s.id, s]));
  const filesByMsg = new Map<string, typeof fileRows>();
  for (const f of fileRows) {
    if (!f.messageId) continue;
    const list = filesByMsg.get(f.messageId) ?? [];
    list.push(f);
    filesByMsg.set(f.messageId, list);
  }

  const attemptByQuiz = new Map(attemptRows.map((a) => [a.quizId, a]));
  const quizByMsg = new Map<string, QuizData>();
  for (const q of quizRows) {
    const attempt = attemptByQuiz.get(q.id);
    quizByMsg.set(q.messageId, {
      id: q.id,
      title: q.title,
      course: chat.course,
      questionCount: q.questionCount,
      questions: questionRows
        .filter((qq) => qq.quizId === q.id)
        .map((qq) => ({
          id: qq.id,
          position: qq.position,
          prompt: qq.prompt,
          options: (qq.options as string[]) ?? [],
          correctIndex: qq.correctIndex,
          explanation: qq.explanation,
        })),
      answers:
        (attempt?.answers as Record<
          string,
          { selectedIndex?: number; revealed?: boolean }
        >) ?? {},
      correctCount: attempt?.correctCount ?? 0,
    });
  }

  const assignmentById = new Map(written.map((a) => [a.id, a]));
  let templateId: string | null = null;
  let totalChars = 0;
  const formatted: Message[] = msgRows.map((m) => {
    const parts = partsOf(m.parts);
    const text = parts
      .filter((p) => p.type === "text" && typeof p.text === "string")
      .map((p) => p.text)
      .join("\n\n");
    totalChars += text.length;

    if (m.role === "user") {
      const skill = m.skillId ? (skillById.get(m.skillId) ?? null) : null;
      const templatePart = parts.find((p) => p.type === "template");
      const request = requestOf(m);
      templateId = request.templateId;
      return {
        id: m.id,
        role: "user",
        text,
        skill,
        templateName: templatePart?.templateName ?? null,
        command: request.command,
        attachments: (filesByMsg.get(m.id) ?? []).map((f) => ({
          id: f.id,
          name: f.name,
          kind: f.kind as AttachmentKind,
          meta: describeFile(f.kind, f.sizeBytes),
        })),
      };
    }

    const sources = parts
      .filter((p) => p.type === "source-url" && p.url)
      .map((p) => ({ title: p.title ?? p.url ?? "", url: p.url ?? "" }));
    const quiz = quizByMsg.get(m.id) ?? null;
    const assignmentPart = parts.find((p) => p.type === "assignment");
    const modelLabel = m.modelId
      ? (modelNameById.get(m.modelId) ?? m.modelId)
      : "StudyBot";
    const metaParts = [modelLabel];
    if (quiz) metaParts.push(`Quiz · ${quiz.questionCount} questions`);
    if (sources.length > 0) metaParts.push(`${sources.length} sources`);
    if (m.humanized) metaParts.push("Humanized");

    return {
      id: m.id,
      role: "assistant",
      text,
      modelId: m.modelId,
      feedback: m.feedback,
      humanized: m.humanized,
      quiz,
      sources,
      // A deleted assignment leaves only its text behind
      assignment:
        assignmentById.get(assignmentPart?.assignmentId ?? "") ?? null,
      isCutOff: assignmentPart?.isCutOff ?? false,
      templateId,
      meta: metaParts.join(" · "),
    };
  });

  const contextUsed = Math.min(
    95,
    Math.max(4, Math.round((totalChars / 40000) * 100)),
  );

  return Response.json({
    conversation: {
      id: chat.id,
      title: chat.title,
      course: chat.course,
      contextUsed,
      messages: formatted,
    },
  });
});

export const PATCH = withSession<RouteCtx>(async (req, ctx, session) => {
  const { chatId } = await ctx.params;
  if (!isValidUuid(chatId)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Chat not found" } },
      { status: 404 },
    );
  }
  const body = await req.json().catch(() => ({}));
  const parsed = patchChatSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid update body" } },
      { status: 400 },
    );
  }

  const updateData: Partial<typeof chats.$inferInsert> = {};
  if (parsed.data.title !== undefined) updateData.title = parsed.data.title;
  if (parsed.data.course !== undefined) updateData.course = parsed.data.course;
  if (parsed.data.pinned !== undefined) {
    updateData.pinnedAt = parsed.data.pinned ? new Date() : null;
  }

  if (Object.keys(updateData).length === 0) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "No fields to update" } },
      { status: 400 },
    );
  }

  const [updated] = await db
    .update(chats)
    .set(updateData)
    .where(and(eq(chats.id, chatId), eq(chats.userId, session.user.id)))
    .returning();

  if (!updated) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Chat not found" } },
      { status: 404 },
    );
  }

  return Response.json({
    chat: {
      id: updated.id,
      title: updated.title,
      course: updated.course,
      pinnedAt: updated.pinnedAt ? updated.pinnedAt.toISOString() : null,
      updatedAt: updated.updatedAt.toISOString(),
    },
  });
});

export const DELETE = withSession<RouteCtx>(async (_req, ctx, session) => {
  const { chatId } = await ctx.params;
  if (!isValidUuid(chatId)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Chat not found" } },
      { status: 404 },
    );
  }
  const deleted = await db
    .delete(chats)
    .where(and(eq(chats.id, chatId), eq(chats.userId, session.user.id)))
    .returning({ id: chats.id });

  if (deleted.length === 0) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Chat not found" } },
      { status: 404 },
    );
  }

  return Response.json({ deletedId: chatId });
});
