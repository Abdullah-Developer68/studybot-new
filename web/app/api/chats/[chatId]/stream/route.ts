import { streamText } from "ai";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import {
  chats,
  creditLedger,
  files,
  messages,
  models,
  quizQuestions,
  quizzes,
  skills,
  templates,
} from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import {
  DEFAULT_FREE_MODEL_ID,
  buildCandidateModels,
  generateTextWithFallback,
  getOpenRouter,
  getOpenRouterModelOptions,
  isOpenRouterDailyLimitError,
} from "@/lib/openrouter";
import { ensureSystemSeeded } from "@/lib/seed";
import { isValidUuid } from "@/lib/utils";

type RouteCtx = { params: Promise<{ chatId: string }> };

const sendMessageSchema = z.object({
  text: z.string().trim().min(1).max(20000),
  modelId: z.string().trim().optional(),
  skillId: z.string().uuid().nullable().optional(),
  templateId: z.string().uuid().nullable().optional(),
  fileIds: z.array(z.string().uuid()).max(10).optional(),
  webSearch: z.boolean().optional(),
  regenerate: z.boolean().optional(),
});

const QUIZ_INTENT_RE =
  /\b(quiz me|multiple[- ]choice|practice questions|mcq|test me on)\b/i;

function extractCourseCode(text: string): string | null {
  const m = text.match(/\b([A-Z]{2,5}\s?\d{3})\b/);
  return m ? m[1].replace(/\s+/, " ") : null;
}

// Streams a verified free OpenRouter response and saves messages (plus optional quiz) to Postgres
export const POST = withSession<RouteCtx>(async (req, ctx, session) => {
  const { chatId } = await ctx.params;
  if (!isValidUuid(chatId)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Chat not found" } },
      { status: 404 },
    );
  }

  const userId = session.user.id;
  await ensureSystemSeeded();

  const body = await req.json().catch(() => ({}));
  const parsed = sendMessageSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid message payload" } },
      { status: 400 },
    );
  }

  const [chat] = await db
    .select()
    .from(chats)
    .where(and(eq(chats.id, chatId), eq(chats.userId, userId)))
    .limit(1);

  if (!chat) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Chat not found" } },
      { status: 404 },
    );
  }

  const {
    text,
    modelId = DEFAULT_FREE_MODEL_ID,
    skillId = null,
    templateId = null,
    fileIds = [],
    webSearch = false,
    regenerate = false,
  } = parsed.data;

  const [skillRow, templateRow, attachedFiles, modelRow, defaultModelRow] =
    await Promise.all([
      skillId
        ? db
            .select()
            .from(skills)
            .where(and(eq(skills.id, skillId), eq(skills.userId, userId)))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
      templateId
        ? db
            .select()
            .from(templates)
            .where(eq(templates.id, templateId))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
      fileIds.length > 0
        ? db
            .select()
            .from(files)
            .where(and(eq(files.userId, userId), inArray(files.id, fileIds)))
        : Promise.resolve([]),
      db
        .select()
        .from(models)
        .where(eq(models.id, modelId))
        .limit(1)
        .then((r) => r[0] ?? null),
      db
        .select()
        .from(models)
        .where(eq(models.id, DEFAULT_FREE_MODEL_ID))
        .limit(1)
        .then((r) => r[0] ?? null),
    ]);

  const effectiveModelRow =
    modelRow && modelRow.isEnabled ? modelRow : defaultModelRow;
  const persistedModelId = effectiveModelRow?.id ?? null;
  const openrouterTarget =
    effectiveModelRow?.openrouterId || modelRow?.openrouterId || modelId;

  if (!regenerate) {
    const userParts: Array<Record<string, unknown>> = [{ type: "text", text }];
    if (templateRow) {
      userParts.push({
        type: "template",
        templateId: templateRow.id,
        templateName: templateRow.name,
      });
    }

    const [userMsg] = await db
      .insert(messages)
      .values({
        chatId: chat.id,
        role: "user",
        parts: userParts,
        skillId: skillRow?.id ?? null,
      })
      .returning();

    if (userMsg && attachedFiles.length > 0) {
      await db
        .update(files)
        .set({ messageId: userMsg.id })
        .where(
          and(
            eq(files.userId, userId),
            inArray(
              files.id,
              attachedFiles.map((f) => f.id),
            ),
          ),
        );
    }

    if (chat.title === "New chat") {
      const cleanTitle = text.replace(/\s+/g, " ").trim().slice(0, 60);
      const detectedCourse = extractCourseCode(text);
      await db
        .update(chats)
        .set({
          title: cleanTitle || "New chat",
          course: chat.course ?? detectedCourse,
        })
        .where(eq(chats.id, chat.id));
    }
  }

  const historyRows = await db
    .select()
    .from(messages)
    .where(eq(messages.chatId, chat.id))
    .orderBy(asc(messages.createdAt));

  // When regenerating, exclude the trailing assistant reply from model input so the prompt ends with the user turn
  let regenTargetId: string | null = null;
  let effectiveHistory = historyRows;
  if (regenerate && historyRows.length > 0) {
    const lastRow = historyRows[historyRows.length - 1];
    if (lastRow.role === "assistant") {
      regenTargetId = lastRow.id;
      effectiveHistory = historyRows.slice(0, -1);
    }
  }

  const conversationMessages = effectiveHistory
    .slice(-12)
    .map((m) => {
      const parts = Array.isArray(m.parts)
        ? (m.parts as Array<{ type: string; text?: string }>)
        : [];
      const content = parts
        .filter((p) => p.type === "text" && p.text)
        .map((p) => p.text)
        .join("\n")
        .trim();
      return {
        role: m.role as "user" | "assistant",
        content,
      };
    })
    .filter((m) => m.content.length > 0);

  if (conversationMessages.length === 0) {
    conversationMessages.push({ role: "user", content: text });
  }

  const systemParts = [
    "You are StudyBot, a concise, accurate AI study assistant for university students. Use clear Markdown with tables and fenced code blocks when helpful.",
  ];
  if (skillRow) {
    systemParts.push(
      `Active StudyBot Skill (/${skillRow.command} — ${skillRow.name}):\n${skillRow.instructions}`,
    );
  }
  if (templateRow) {
    const tplBody = (templateRow.body as { markdown?: string })?.markdown ?? "";
    systemParts.push(
      `The student referenced template "${templateRow.name}". Structure the assignment cleanly following this template outline:\n${tplBody}`,
    );
  }
  if (attachedFiles.length > 0) {
    const excerpts = attachedFiles
      .map(
        (f) =>
          `--- File: ${f.name} ---\n${(f.extractedText ?? "").slice(0, 6000)}`,
      )
      .join("\n\n");
    systemParts.push(`Attached course material:\n${excerpts}`);
  }

  const openrouter = getOpenRouter();
  const candidates = buildCandidateModels(openrouterTarget, webSearch);
  const creditsCost = effectiveModelRow?.costTier ?? 1;

  // Interactive Quiz Mode when the prompt explicitly asks for a quiz
  if (QUIZ_INTENT_RE.test(text)) {
    try {
      const rawJson = await generateTextWithFallback({
        modelId: openrouterTarget,
        system: `${systemParts.join("\n\n")}\n\nGenerate a multiple-choice study quiz as STRICT JSON with no markdown fences, matching this exact shape:\n{"intro":"short friendly intro sentence","title":"short quiz title","questions":[{"prompt":"question text","options":["opt A","opt B","opt C","opt D"],"correctIndex":0,"explanation":"short clear explanation"}]}\nInclude 4 high-quality questions.`,
        prompt: text,
        maxOutputTokens: 2048,
      });

      const cleaned = rawJson
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```\s*$/i, "")
        .trim();
      const firstBrace = cleaned.indexOf("{");
      const lastBrace = cleaned.lastIndexOf("}");
      const jsonSlice =
        firstBrace >= 0 && lastBrace > firstBrace
          ? cleaned.slice(firstBrace, lastBrace + 1)
          : cleaned;
      const quizObj = JSON.parse(jsonSlice) as {
        intro?: string;
        title?: string;
        questions?: Array<{
          prompt: string;
          options: string[];
          correctIndex: number;
          explanation: string;
        }>;
      };

      const validQuestions = Array.isArray(quizObj.questions)
        ? quizObj.questions.filter(
            (q) =>
              typeof q?.prompt === "string" &&
              q.prompt.trim().length > 0 &&
              Array.isArray(q.options) &&
              q.options.length >= 2,
          )
        : [];

      if (validQuestions.length > 0) {
        const intro =
          quizObj.intro ||
          "Here's a practice quiz. Pick an option to check it, or use See answer if you're stuck.";
        const [assistantMsg] = await db
          .insert(messages)
          .values({
            chatId: chat.id,
            role: "assistant",
            modelId: persistedModelId,
            creditsUsed: creditsCost,
            parts: [{ type: "text", text: intro }],
          })
          .returning();

        const [quiz] = await db
          .insert(quizzes)
          .values({
            messageId: assistantMsg.id,
            title: quizObj.title || "Practice quiz",
            questionCount: validQuestions.length,
          })
          .returning();

        await db.insert(quizQuestions).values(
          validQuestions.map((q, idx) => {
            const opts = q.options.slice(0, 4);
            const maxIdx = Math.max(0, opts.length - 1);
            return {
              quizId: quiz.id,
              position: idx + 1,
              prompt: q.prompt,
              options: opts,
              correctIndex: Math.max(
                0,
                Math.min(maxIdx, Number(q.correctIndex) || 0),
              ),
              explanation: q.explanation || "",
            };
          }),
        );

        await db.insert(creditLedger).values({
          userId,
          delta: -creditsCost,
          reason: "chat",
          messageId: assistantMsg.id,
        });

        await db
          .update(chats)
          .set({ updatedAt: new Date() })
          .where(eq(chats.id, chat.id));

        return new Response(intro, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
            "X-StudyBot-Quiz-Created": quiz.id,
          },
        });
      }
    } catch (err) {
      console.error(
        "[chat/stream] quiz generation failed, falling back to text:",
        err instanceof Error ? err.message : err,
      );
    }
  }

  // Standard streaming response via verified free OpenRouter models with fast failover
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let fullReply = "";
      let succeeded = false;
      let closed = false;
      let dailyLimitHit = false;

      const safeEnqueue = (chunk: string) => {
        if (closed || req.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      const safeClose = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // Ignore already-closed controller
        }
      };

      for (const candidate of candidates) {
        if (req.signal.aborted || dailyLimitHit) break;
        let streamErr: unknown = null;
        try {
          const result = streamText({
            model: openrouter(candidate, getOpenRouterModelOptions(candidate)),
            system: systemParts.join("\n\n"),
            messages: conversationMessages,
            maxOutputTokens: 2048,
            maxRetries: 0,
            abortSignal: AbortSignal.any([
              req.signal,
              AbortSignal.timeout(25_000),
            ]),
            onError: ({ error }) => {
              streamErr = error;
            },
          });

          for await (const part of result.fullStream) {
            if (part.type === "text-delta" && part.text) {
              fullReply += part.text;
              safeEnqueue(part.text);
            } else if (part.type === "error") {
              streamErr = part.error;
            }
          }

          if (fullReply.trim().length > 0) {
            succeeded = true;
            break;
          }

          if (streamErr) {
            console.error(
              `[chat/stream] candidate ${candidate} stream error:`,
              streamErr instanceof Error ? streamErr.message : streamErr,
            );
            if (isOpenRouterDailyLimitError(streamErr)) {
              dailyLimitHit = true;
              break;
            }
          }
        } catch (err) {
          console.error(
            `[chat/stream] candidate ${candidate} failed:`,
            err instanceof Error ? err.message : err,
          );
          if (isOpenRouterDailyLimitError(err)) {
            dailyLimitHit = true;
            break;
          }
          // Avoid duplicating output if tokens were already streamed to the client
          if (fullReply.trim().length > 0) {
            succeeded = true;
            break;
          }
        }
      }

      // Final non-streaming fallback only if nothing streamed and daily quota is not exhausted
      if (!succeeded && !dailyLimitHit && !req.signal.aborted) {
        try {
          const fallbackText = await generateTextWithFallback({
            modelId: openrouterTarget,
            system: systemParts.join("\n\n"),
            messages: conversationMessages,
            maxOutputTokens: 2048,
          });
          if (fallbackText) {
            fullReply = fallbackText;
            succeeded = true;
            safeEnqueue(fallbackText);
          }
        } catch (err) {
          if (isOpenRouterDailyLimitError(err)) {
            dailyLimitHit = true;
          }
          console.error(
            "[chat/stream] final fallback failed:",
            err instanceof Error ? err.message : err,
          );
        }
      }

      if (succeeded && fullReply.trim()) {
        try {
          let savedMsgId: string | null = null;
          if (regenTargetId) {
            const [updated] = await db
              .update(messages)
              .set({
                modelId: persistedModelId,
                creditsUsed: creditsCost,
                feedback: null,
                parts: [{ type: "text", text: fullReply }],
              })
              .where(eq(messages.id, regenTargetId))
              .returning({ id: messages.id });
            savedMsgId = updated?.id ?? null;
          }

          if (!savedMsgId) {
            const [assistantMsg] = await db
              .insert(messages)
              .values({
                chatId: chat.id,
                role: "assistant",
                modelId: persistedModelId,
                creditsUsed: creditsCost,
                parts: [{ type: "text", text: fullReply }],
              })
              .returning({ id: messages.id });
            savedMsgId = assistantMsg?.id ?? null;
          }

          if (savedMsgId) {
            await db.insert(creditLedger).values({
              userId,
              delta: -creditsCost,
              reason: "chat",
              messageId: savedMsgId,
            });
          }
          await db
            .update(chats)
            .set({ updatedAt: new Date() })
            .where(eq(chats.id, chat.id));
        } catch (err) {
          console.error(
            "[chat/stream] failed to persist assistant message:",
            err instanceof Error ? err.message : err,
          );
        }
      } else if (!req.signal.aborted) {
        const notice = dailyLimitHit
          ? "__STUDYBOT_ERROR__:OpenRouter free-tier daily limit (50 requests/day) has been reached for this API key. Please try again after the daily reset or configure a key with higher quota."
          : "__STUDYBOT_ERROR__:I couldn't reach OpenRouter right now (upstream free models may be temporarily rate-limited). Please try again in a moment.";
        safeEnqueue(notice);
      }

      safeClose();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
});
