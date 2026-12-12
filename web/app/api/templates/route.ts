import { desc, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { templateFields, templates, userSettings } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import type { TemplatePageSetup } from "@/types/template";

const createTemplateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(300).optional(),
  category: z
    .enum(["essay", "lab_report", "report", "cover_page"])
    .default("essay"),
  markdown: z.string().max(100000).optional(),
  fields: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(60),
        label: z.string().trim().min(1).max(80),
        fillFrom: z
          .enum([
            "assignment_title",
            "student_name",
            "university",
            "course",
            "instructor",
            "due_date",
            "custom",
          ])
          .default("custom"),
        required: z.boolean().default(false),
      }),
    )
    .optional(),
});

export const GET = withSession(async (_req, _ctx, session) => {
  const userId = session.user.id;
  const [tplRows, fieldRows, [settingsRow]] = await Promise.all([
    db
      .select()
      .from(templates)
      .where(or(isNull(templates.userId), eq(templates.userId, userId)))
      .orderBy(desc(templates.usageCount), desc(templates.updatedAt)),
    db.select().from(templateFields),
    db
      .select({ defaultTemplateId: userSettings.defaultTemplateId })
      .from(userSettings)
      .where(eq(userSettings.userId, userId))
      .limit(1),
  ]);

  const fieldsByTpl = new Map<string, typeof fieldRows>();
  for (const f of fieldRows) {
    const list = fieldsByTpl.get(f.templateId) ?? [];
    list.push(f);
    fieldsByTpl.set(f.templateId, list);
  }

  return Response.json({
    templates: tplRows.map((t) => ({
      id: t.id,
      userId: t.userId,
      name: t.name,
      description: t.description,
      category: t.category,
      body: t.body as { markdown: string },
      pageSetup: t.pageSetup as TemplatePageSetup,
      starred: t.starred,
      isDefault: settingsRow?.defaultTemplateId === t.id,
      usageCount: t.usageCount,
      fields: (fieldsByTpl.get(t.id) ?? [])
        .sort((a, b) => a.position - b.position)
        .map((f) => ({
          id: f.id,
          key: f.key,
          label: f.label,
          fillFrom: f.fillFrom,
          required: f.required,
          position: f.position,
        })),
      updatedAt: t.updatedAt.toISOString(),
    })),
  });
});

export const POST = withSession(async (req, _ctx, session) => {
  const body = await req.json().catch(() => ({}));
  const parsed = createTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid template data" } },
      { status: 400 },
    );
  }

  const defaultFields = parsed.data.fields ?? [
    {
      key: "paper_title",
      label: "Paper title",
      fillFrom: "assignment_title" as const,
      required: true,
    },
    {
      key: "student_name",
      label: "Student name",
      fillFrom: "student_name" as const,
      required: true,
    },
    {
      key: "course",
      label: "Course",
      fillFrom: "course" as const,
      required: false,
    },
    {
      key: "due_date",
      label: "Due date",
      fillFrom: "due_date" as const,
      required: false,
    },
  ];

  const markdown =
    parsed.data.markdown ??
    "# {{paper_title}}\n\n{{student_name}}\n{{course}}\n{{due_date}}\n\n## Introduction\nWrite your opening argument here.\n\n## Main Body\nDevelop supporting points with references.\n\n## Conclusion\nSummarise your key conclusions.";

  const pageSetup: TemplatePageSetup = {
    paper: "A4",
    margins: "2.54 cm",
    lineSpacing: "Double",
    font: "Times New Roman",
    fontSize: 12,
    headerLeft: "",
    headerRight: "1",
    footerLeft: "",
    footerRight: "",
  };

  const [created] = await db
    .insert(templates)
    .values({
      userId: session.user.id,
      name: parsed.data.name,
      description: parsed.data.description ?? "Custom template",
      category: parsed.data.category,
      body: { markdown },
      pageSetup,
      starred: false,
    })
    .returning();

  const savedFields = [];
  for (let i = 0; i < defaultFields.length; i++) {
    const f = defaultFields[i];
    const [inserted] = await db
      .insert(templateFields)
      .values({
        templateId: created.id,
        key: f.key,
        label: f.label,
        fillFrom: f.fillFrom,
        required: f.required,
        position: i,
      })
      .returning();
    if (inserted) savedFields.push(inserted);
  }

  return Response.json(
    {
      template: {
        id: created.id,
        userId: created.userId,
        name: created.name,
        description: created.description,
        category: created.category,
        body: { markdown },
        pageSetup,
        starred: created.starred,
        isDefault: false,
        usageCount: created.usageCount,
        fields: savedFields,
        updatedAt: created.updatedAt.toISOString(),
      },
    },
    { status: 201 },
  );
});
