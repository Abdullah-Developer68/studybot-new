import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { chats, messages, quizQuestions, quizzes } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { EMPTY_DOC } from "@/lib/assignment-docs";
import { messageText } from "@/lib/chat-messages";
import { cleanModelMarkdown } from "@/lib/editor/edit-doc";
import { withMarkdown } from "@/lib/editor/markdown-doc";
import { loadDocImages, loadTemplate } from "@/lib/export/load";
import { renderExport } from "@/lib/export/render";
import { fileResponse } from "@/lib/export/response";
import { isValidUuid } from "@/lib/utils";

type RouteCtx = { params: Promise<{ messageId: string }> };

export const maxDuration = 120;

const exportSchema = z.object({
  format: z.enum(["pdf", "docx"]),
  templateId: z.string().uuid().nullable().optional(),
  title: z.string().trim().max(200).optional(),
  course: z.string().trim().max(80).nullable().optional(),
  // Template fields only the student knows, such as the instructor
  values: z.record(z.string().max(60), z.string().max(300)).optional(),
});

const refuse = (code: string, message: string, status: number) =>
  Response.json({ error: { code, message } }, { status });

const LETTERS = "ABCDEFGH";

// A quiz as text, with the answers on a page of their own
async function quizMarkdown(messageId: string): Promise<string> {
  const rows = await db
    .select({
      prompt: quizQuestions.prompt,
      options: quizQuestions.options,
      correctIndex: quizQuestions.correctIndex,
      explanation: quizQuestions.explanation,
    })
    .from(quizQuestions)
    .innerJoin(quizzes, eq(quizzes.id, quizQuestions.quizId))
    .where(eq(quizzes.messageId, messageId))
    .orderBy(asc(quizQuestions.position));
  if (!rows.length) return "";
  const questions = rows.map(
    ({ prompt, options }, i) =>
      `**${i + 1}. ${prompt}**\n\n${(options as string[])
        .map((option, o) => `${LETTERS[o]}) ${option}`)
        .join("\n\n")}`,
  );
  const answers = rows.map(
    ({ correctIndex, explanation }, i) =>
      `**${i + 1}. ${LETTERS[correctIndex]}** ${explanation}`,
  );
  return [...questions, "<!-- pagebreak -->", "## Answers", ...answers].join(
    "\n\n",
  );
}

// Downloads one chat message as PDF or Word, laid out like the chosen template
export const POST = withSession<RouteCtx>(async (req, ctx, session) => {
  const { messageId } = await ctx.params;
  if (!isValidUuid(messageId))
    return refuse("NOT_FOUND", "Message not found", 404);
  const parsed = exportSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success)
    return refuse("BAD_REQUEST", "Invalid export options", 400);

  const userId = session.user.id;
  const readMessage = db
    .select({ parts: messages.parts, title: chats.title, course: chats.course })
    .from(messages)
    .innerJoin(chats, eq(chats.id, messages.chatId))
    .where(and(eq(messages.id, messageId), eq(chats.userId, userId)))
    .limit(1);
  const [[message], quiz] = await Promise.all([
    readMessage,
    quizMarkdown(messageId),
  ]);
  if (!message) return refuse("NOT_FOUND", "Message not found", 404);
  const text = [cleanModelMarkdown(messageText(message.parts)), quiz]
    .filter(Boolean)
    .join("\n\n");
  if (!text) return refuse("EMPTY", "This message has no text to export", 400);

  const { format, templateId, values } = parsed.data;
  const title = parsed.data.title || message.title;
  const course =
    parsed.data.course === undefined ? message.course : parsed.data.course;
  const doc = withMarkdown({ ...EMPTY_DOC, lineSpacing: "single" }, text);
  try {
    const [template, images] = await Promise.all([
      templateId
        ? loadTemplate(templateId, userId, { title, course, values })
        : null,
      loadDocImages(doc, userId),
    ]);
    if (templateId && !template)
      return refuse("NOT_FOUND", "Template not found", 404);
    const bytes = await renderExport({ title, doc, template, images, format });
    return fileResponse(bytes, title, format);
  } catch (err) {
    console.error(`[messages/export] ${messageId} failed:`, err);
    return refuse(
      "EXPORT_FAILED",
      "The file could not be created. Please try again.",
      500,
    );
  }
});
