import { generateText, streamText } from "ai";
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
import { getOpenRouter, resolveOpenRouterModelId } from "@/lib/openrouter";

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

// Streams an OpenRouter response and saves messages (plus optional quiz) to Postgres
export const POST = withSession<RouteCtx>(async (req, ctx, session) => {
  const { chatId } = await ctx.params;
  const userId = session.user.id;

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
    modelId = "gpt-6-luna",
    skillId = null,
    templateId = null,
    fileIds = [],
    webSearch = false,
    regenerate = false,
  } = parsed.data;

  // Load optional skill, template, and attached files
  const [skillRow, templateRow, attachedFiles, modelRow] = await Promise.all([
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
  ]);

  // Persist user message unless regenerating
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

    // Auto-title chat on its first message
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

  // Load recent conversation history for context
  const historyRows = await db
    .select()
    .from(messages)
    .where(eq(messages.chatId, chat.id))
    .orderBy(asc(messages.createdAt));

  const conversationMessages = historyRows.slice(-12).map((m) => {
    const parts = Array.isArray(m.parts)
      ? (m.parts as Array<{ type: string; text?: string }>)
      : [];
    const content = parts
      .filter((p) => p.type === "text" && p.text)
      .map((p) => p.text)
      .join("\n");
    return {
      role: m.role as "user" | "assistant",
      content,
    };
  });

  // Build system prompt combining StudyBot identity, active skill, template, and uploaded files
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
  const resolvedModel = resolveOpenRouterModelId(
    modelRow?.openrouterId || modelId,
    webSearch,
  );
  const creditsCost = modelRow?.costTier ?? 1;

  // Interactive Quiz Mode when the prompt explicitly asks for a quiz
  if (QUIZ_INTENT_RE.test(text)) {
    const { text: rawJson } = await generateText({
      model: openrouter(
        resolveOpenRouterModelId(modelRow?.openrouterId || modelId, false),
      ),
      system: `${systemParts.join("\n\n")}\n\nGenerate a multiple-choice study quiz as STRICT JSON with no markdown fences, matching this exact shape:\n{"intro":"short friendly intro sentence","title":"short quiz title","questions":[{"prompt":"question text","options":["opt A","opt B","opt C","opt D"],"correctIndex":0,"explanation":"short clear explanation"}]}\nInclude 4 to 6 high-quality questions.`,
      prompt: text,
      maxOutputTokens: 1600,
    });

    try {
      const cleaned = rawJson
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```\s*$/i, "")
        .trim();
      const quizObj = JSON.parse(cleaned) as {
        intro?: string;
        title?: string;
        questions?: Array<{
          prompt: string;
          options: string[];
          correctIndex: number;
          explanation: string;
        }>;
      };

      if (Array.isArray(quizObj.questions) && quizObj.questions.length > 0) {
        const intro =
          quizObj.intro ||
          "Here's a practice quiz. Pick an option to check it, or use See answer if you're stuck.";
        const [assistantMsg] = await db
          .insert(messages)
          .values({
            chatId: chat.id,
            role: "assistant",
            modelId: modelRow?.id ?? "gpt-6-luna",
            creditsUsed: creditsCost,
            parts: [{ type: "text", text: intro }],
          })
          .returning();

        const [quiz] = await db
          .insert(quizzes)
          .values({
            messageId: assistantMsg.id,
            title: quizObj.title || "Practice quiz",
            questionCount: quizObj.questions.length,
          })
          .returning();

        await db.insert(quizQuestions).values(
          quizObj.questions.map((q, idx) => ({
            quizId: quiz.id,
            position: idx + 1,
            prompt: q.prompt,
            options: q.options.slice(0, 4),
            correctIndex: Math.max(0, Math.min(3, q.correctIndex)),
            explanation: q.explanation,
          })),
        );

        await db.insert(creditLedger).values({
          userId,
          delta: -creditsCost,
          reason: "chat",
          messageId: assistantMsg.id,
        });

        return new Response(intro, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "X-StudyBot-Quiz-Created": quiz.id,
          },
        });
      }
    } catch {
      // Fall through to normal text stream if JSON parsing fails
    }
  }

  // Standard streaming response via OpenRouter with automatic free-router fallback
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let fullReply = "";
      const candidates = Array.from(
        new Set([resolvedModel, "openrouter/free"]),
      );
      let succeeded = false;

      for (const candidate of candidates) {
        try {
          const result = streamText({
            model: openrouter(candidate),
            system: systemParts.join("\n\n"),
            messages: conversationMessages,
            maxOutputTokens: 1600,
          });
          for await (const delta of result.textStream) {
            if (!delta) continue;
            fullReply += delta;
            controller.enqueue(encoder.encode(delta));
          }
          if (fullReply.trim().length > 0) {
            succeeded = true;
            break;
          }
        } catch {
          // Try next fallback model if current provider errors or rate-limits
        }
      }

      if (succeeded && fullReply.trim()) {
        const [assistantMsg] = await db
          .insert(messages)
          .values({
            chatId: chat.id,
            role: "assistant",
            modelId: modelRow?.id ?? "gpt-6-luna",
            creditsUsed: creditsCost,
            parts: [{ type: "text", text: fullReply }],
          })
          .returning();

        if (assistantMsg) {
          await db.insert(creditLedger).values({
            userId,
            delta: -creditsCost,
            reason: "chat",
            messageId: assistantMsg.id,
          });
        }
        await db
          .update(chats)
          .set({ updatedAt: new Date() })
          .where(eq(chats.id, chat.id));
      } else {
        const fallbackNotice =
          "I couldn't reach the model provider right now. Please try again in a moment.";
        controller.enqueue(encoder.encode(fallbackNotice));
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
});
