import { desc, eq, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { assignments, templates, users } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { countDocWords, markdownToBlocks } from "@/lib/document";
import type { AssignmentDoc } from "@/types/assignment";

const createAssignmentSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  course: z.string().trim().max(40).nullable().optional(),
  templateId: z.string().uuid().nullable().optional(),
  chatId: z.string().uuid().nullable().optional(),
  wordTarget: z.number().int().min(100).max(50000).nullable().optional(),
  initialMarkdown: z.string().max(100000).optional(),
});

export const GET = withSession(async (_req, _ctx, session) => {
  const userId = session.user.id;
  const [rows, tplRows] = await Promise.all([
    db
      .select()
      .from(assignments)
      .where(eq(assignments.userId, userId))
      .orderBy(desc(assignments.updatedAt)),
    db
      .select({ id: templates.id, name: templates.name })
      .from(templates)
      .where(or(isNull(templates.userId), eq(templates.userId, userId))),
  ]);

  const tplMap = new Map(tplRows.map((t) => [t.id, t.name]));

  return Response.json({
    assignments: rows.map((a) => ({
      id: a.id,
      title: a.title,
      course: a.course,
      templateId: a.templateId,
      templateName: a.templateId ? (tplMap.get(a.templateId) ?? null) : null,
      fileFormat: a.fileFormat,
      status: a.status,
      aiScore: a.aiScore,
      wordCount: countDocWords(a.doc as AssignmentDoc),
      wordTarget: a.wordTarget,
      updatedAt: a.updatedAt.toISOString(),
    })),
  });
});

export const POST = withSession(async (req, _ctx, session) => {
  const body = await req.json().catch(() => ({}));
  const parsed = createAssignmentSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid assignment payload" } },
      { status: 400 },
    );
  }

  const userId = session.user.id;
  const [userRow] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const studentName = userRow?.name ?? "Student";
  const title = parsed.data.title ?? "Untitled assignment";
  const course = parsed.data.course ?? "GEN 101";

  let templateName: string | null = null;
  let initialBlocks = parsed.data.initialMarkdown
    ? markdownToBlocks(parsed.data.initialMarkdown)
    : [
        { id: crypto.randomUUID(), type: "title" as const, text: title },
        {
          id: crypto.randomUUID(),
          type: "paragraph" as const,
          text: "Start writing your assignment here, or use AI in the toolbar to draft sections.",
        },
      ];

  if (parsed.data.templateId) {
    const [tpl] = await db
      .select()
      .from(templates)
      .where(eq(templates.id, parsed.data.templateId))
      .limit(1);

    if (tpl) {
      templateName = tpl.name;
      await db
        .update(templates)
        .set({ usageCount: sql`${templates.usageCount} + 1` })
        .where(eq(templates.id, tpl.id));

      if (!parsed.data.initialMarkdown) {
        const rawMd = ((tpl.body as { markdown?: string })?.markdown ?? "")
          .replace(/\{\{paper_title\}\}/g, title)
          .replace(/\{\{student_name\}\}/g, studentName)
          .replace(/\{\{course\}\}/g, course)
          .replace(/\{\{university\}\}/g, "University")
          .replace(/\{\{instructor\}\}/g, "Instructor")
          .replace(
            /\{\{due_date\}\}/g,
            new Date().toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            }),
          );
        initialBlocks = markdownToBlocks(rawMd);
      }
    }
  }

  const doc: AssignmentDoc = {
    font: "Source Serif 4",
    fontSize: 11,
    lineSpacing: "double",
    metaLine: `${studentName} · ${course} · ${new Date().toLocaleDateString(
      "en-GB",
      { day: "numeric", month: "long", year: "numeric" },
    )}`,
    blocks: initialBlocks,
  };

  const [created] = await db
    .insert(assignments)
    .values({
      userId,
      chatId: parsed.data.chatId ?? null,
      templateId: parsed.data.templateId ?? null,
      title,
      course,
      fileFormat: "docx",
      doc,
      status: "draft",
      wordTarget: parsed.data.wordTarget ?? 1500,
    })
    .returning();

  return Response.json(
    {
      assignment: {
        id: created.id,
        title: created.title,
        course: created.course,
        templateId: created.templateId,
        templateName,
        fileFormat: created.fileFormat,
        status: created.status,
        aiScore: created.aiScore,
        wordCount: countDocWords(doc),
        wordTarget: created.wordTarget,
        updatedAt: created.updatedAt.toISOString(),
        doc,
      },
    },
    { status: 201 },
  );
});
