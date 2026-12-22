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
  saveWrittenAssignment,
  templateGuide,
  wholeParagraphs,
  writerPrompt,
} from "@/lib/assignment-writer";
import {
  createChatMessageBuilder,
  messageText,
  requestOf,
} from "@/lib/chat-messages";
import { cleanModelMarkdown } from "@/lib/editor/edit-doc";
import {
  DEFAULT_MODEL_ID,
  buildCandidateModels,
  generateTextWithFallback,
  getModelInputs,
  getOpenRouter,
  getOpenRouterModelOptions,
  isOpenRouterDailyLimitError,
  rankCandidatesForInputs,
} from "@/lib/openrouter";
import { ensureSystemSeeded } from "@/lib/seed";
import { templateUsableBy } from "@/lib/template-access";
import { isValidUuid } from "@/lib/utils";

type RouteCtx = { params: Promise<{ chatId: string }> };

// Writing a whole assignment can take a few minutes on free models
export const maxDuration = 300;

const sendMessageSchema = z.object({
  text: z.string().trim().min(1).max(20000),
  modelId: z.string().trim().optional(),
  skillId: z.string().uuid().nullable().optional(),
  templateId: z.string().uuid().nullable().optional(),
  // "assignment" writes a whole assignment instead of a chat answer
  command: z.enum(["assignment"]).nullable().optional(),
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

// Streams an OpenRouter response and saves messages (plus optional quiz) to Postgres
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
    modelId = DEFAULT_MODEL_ID,
    fileIds = [],
    webSearch = false,
    regenerate = false,
  } = parsed.data;

  const readHistory = () =>
    db
      .select()
      .from(messages)
      .where(eq(messages.chatId, chat.id))
      .orderBy(asc(messages.createdAt));

  // Answering again uses the skill, template and command of the original request
  let historyRows = regenerate ? await readHistory() : [];
  const asked = historyRows.findLast((m) => m.role === "user");
  const {
    skillId = null,
    templateId = null,
    command = null,
  } = asked ? requestOf(asked) : parsed.data;
  const isWriting = command === "assignment";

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
            .where(and(eq(templates.id, templateId), templateUsableBy(userId)))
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
        .where(eq(models.id, DEFAULT_MODEL_ID))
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
    if (command) userParts.push({ type: "command", command });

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

  if (!regenerate) historyRows = await readHistory();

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

  const windowRows = effectiveHistory.slice(-12);
  const history = windowRows
    .map((m) => ({
      id: m.id as string | null,
      role: m.role as "user" | "assistant",
      text: messageText(m.parts),
    }))
    .filter((m) => m.text.length > 0);

  if (history.length === 0) {
    history.push({ id: null, role: "user", text });
  }

  // Files of every user turn in the window, so earlier uploads stay visible to the model
  const historyIds = windowRows.map((m) => m.id);
  const historyFiles =
    historyIds.length > 0
      ? await db
          .select({
            id: files.id,
            messageId: files.messageId,
            kind: files.kind,
            name: files.name,
            r2Key: files.r2Key,
            extractedText: files.extractedText,
          })
          .from(files)
          .where(
            and(eq(files.userId, userId), inArray(files.messageId, historyIds)),
          )
      : [];
  const { build: buildMessages, inputsNeeded } = createChatMessageBuilder(
    history,
    historyFiles,
  );
  const messagesFor = async (openrouterId: string) =>
    (await buildMessages(getModelInputs(openrouterId))).messages;

  const guide = templateRow
    ? await templateGuide(templateRow.id, userId)
    : null;
  const systemParts = [
    isWriting
      ? writerPrompt({ request: text, template: guide })
      : "You are StudyBot, a concise, accurate AI study assistant for university students. Use clear Markdown with tables and fenced code blocks when helpful.",
  ];
  if (skillRow) {
    systemParts.push(
      `Active StudyBot Skill (/${skillRow.command} — ${skillRow.name}):\n${skillRow.instructions}`,
    );
  }
  if (guide && !isWriting) {
    systemParts.push(
      guide.outline
        ? `The student referenced the template "${guide.name}". When they ask for a text, structure it like this template:\n${guide.outline}`
        : `The student referenced the template "${guide.name}". Their text will be placed into it.`,
    );
  }
  const openrouter = getOpenRouter();
  const candidates = rankCandidatesForInputs(
    buildCandidateModels(openrouterTarget, webSearch),
    inputsNeeded,
  );
  const creditsCost = effectiveModelRow?.costTier ?? 1;
  const maxOutputTokens = isWriting ? 8192 : 2048;

  // Interactive Quiz Mode when the prompt explicitly asks for a quiz
  if (!isWriting && QUIZ_INTENT_RE.test(text)) {
    try {
      const rawJson = await generateTextWithFallback({
        modelId: openrouterTarget,
        system: `${systemParts.join("\n\n")}\n\nGenerate a multiple-choice study quiz as STRICT JSON with no markdown fences, matching this exact shape:\n{"intro":"short friendly intro sentence","title":"short quiz title","questions":[{"prompt":"question text","options":["opt A","opt B","opt C","opt D"],"correctIndex":0,"explanation":"short clear explanation"}]}\nInclude 4 high-quality questions.`,
        buildMessages: messagesFor,
        inputs: inputsNeeded,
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

  // Standard streaming response via OpenRouter with fast failover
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

      // Free models can hang, so a model that stays quiet makes way for the next one
      const deadline = AbortSignal.timeout(isWriting ? 270_000 : 150_000);
      const waiting = [...candidates];
      let continued = 0;
      let isCutOff = false;

      while (waiting.length && !req.signal.aborted && !deadline.aborted) {
        const candidate = waiting[0];
        const before = fullReply.length;
        const quiet = new AbortController();
        let quietTimer: ReturnType<typeof setTimeout> | undefined;
        let streamErr: unknown = null;
        let finishReason: string | null = null;
        try {
          const { messages: candidateMessages, sendsFiles } =
            await buildMessages(getModelInputs(candidate));
          // Audio, video and PDFs take longer before the first token
          const patience = sendsFiles ? 90_000 : isWriting ? 45_000 : 25_000;
          const stillThere = () => {
            clearTimeout(quietTimer);
            quietTimer = setTimeout(() => quiet.abort(), patience);
          };
          stillThere();
          const result = streamText({
            model: openrouter(candidate, getOpenRouterModelOptions(candidate)),
            system: systemParts.join("\n\n"),
            messages: fullReply
              ? [
                  ...candidateMessages,
                  { role: "assistant", content: fullReply },
                  {
                    role: "user",
                    content:
                      "Continue the assignment right after your last sentence. Don't repeat or announce anything.",
                  },
                ]
              : candidateMessages,
            maxOutputTokens,
            maxRetries: 0,
            abortSignal: AbortSignal.any([req.signal, quiet.signal, deadline]),
            onError: ({ error }) => {
              streamErr = error;
            },
          });

          for await (const part of result.fullStream) {
            stillThere();
            if (part.type === "text-delta" && part.text) {
              fullReply += part.text;
              safeEnqueue(part.text);
            } else if (part.type === "error") {
              streamErr = part.error;
            } else if (part.type === "abort") {
              streamErr ??= new Error("The model stopped answering");
            } else if (part.type === "finish") {
              finishReason = part.finishReason;
            }
          }
        } catch (err) {
          streamErr = err;
        } finally {
          clearTimeout(quietTimer);
        }

        if (streamErr) {
          console.error(
            `[chat/stream] candidate ${candidate} failed:`,
            streamErr instanceof Error ? streamErr.message : streamErr,
          );
          if (isOpenRouterDailyLimitError(streamErr)) dailyLimitHit = true;
        }
        const wrote = fullReply.length > before;
        isCutOff = finishReason === "length" || !!streamErr;
        if (fullReply.trim()) {
          // A chat answer may end early, an assignment has to be complete
          if (!isWriting || !isCutOff || dailyLimitHit || continued >= 4) break;
          continued += 1;
          if (wrote) {
            fullReply = `${wholeParagraphs(fullReply)}\n\n`;
            safeEnqueue("\n\n");
          }
          if (!fullReply.trim()) fullReply = "";
        }
        if (dailyLimitHit) break;
        if (finishReason !== "length" || !wrote) waiting.shift();
      }
      succeeded = fullReply.trim().length > 0;

      // Final non-streaming fallback only if nothing streamed and daily quota is not exhausted
      if (
        !succeeded &&
        !dailyLimitHit &&
        !req.signal.aborted &&
        !deadline.aborted
      ) {
        try {
          const fallbackText = await generateTextWithFallback({
            modelId: openrouterTarget,
            system: systemParts.join("\n\n"),
            buildMessages: messagesFor,
            inputs: inputsNeeded,
            maxOutputTokens,
            timeoutMs: isWriting ? 60_000 : undefined,
            complete: isWriting,
          });
          if (fallbackText) {
            isCutOff = false;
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
          const parts: Array<Record<string, unknown>> = [
            {
              type: "text",
              text: isWriting ? cleanModelMarkdown(fullReply) : fullReply,
            },
          ];
          if (isWriting) {
            const written = await saveWrittenAssignment({
              answer: fullReply,
              request: text,
              userId,
              chatId: chat.id,
              course: chat.course ?? extractCourseCode(text),
              templateId: templateRow?.id ?? null,
            }).catch((err) => {
              console.error("[chat/stream] saving the assignment failed:", err);
              return null;
            });
            if (written) {
              parts.push({
                type: "assignment",
                assignmentId: written.id,
                isCutOff,
              });
            }
          }
          if (regenTargetId) {
            const [updated] = await db
              .update(messages)
              .set({
                modelId: persistedModelId,
                creditsUsed: creditsCost,
                feedback: null,
                parts,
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
                parts,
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
