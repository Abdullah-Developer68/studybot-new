import { and, asc, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { templateFields, templates, userSettings } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { isValidUuid } from "@/lib/utils";
import type { TemplatePageSetup } from "@/types/template";

type RouteCtx = { params: Promise<{ id: string }> };

const patchTemplateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  category: z.enum(["essay", "lab_report", "report", "cover_page"]).optional(),
  body: z.object({ markdown: z.string() }).optional(),
  pageSetup: z.any().optional(),
  starred: z.boolean().optional(),
  isDefault: z.boolean().optional(),
  fields: z
    .array(
      z.object({
        id: z.string().optional(),
        key: z.string().trim().min(1).max(60),
        label: z.string().trim().min(1).max(80),
        fillFrom: z.enum([
          "assignment_title",
          "student_name",
          "university",
          "course",
          "instructor",
          "due_date",
          "custom",
        ]),
        required: z.boolean(),
        position: z.number().int().min(0),
      }),
    )
    .optional(),
});

export const GET = withSession<RouteCtx>(async (_req, ctx, session) => {
  const { id } = await ctx.params;
  if (!isValidUuid(id)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Template not found" } },
      { status: 404 },
    );
  }
  const userId = session.user.id;

  const [tpl] = await db
    .select()
    .from(templates)
    .where(
      and(
        eq(templates.id, id),
        or(isNull(templates.userId), eq(templates.userId, userId)),
      ),
    )
    .limit(1);

  if (!tpl) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Template not found" } },
      { status: 404 },
    );
  }

  const [fields, [settingsRow]] = await Promise.all([
    db
      .select()
      .from(templateFields)
      .where(eq(templateFields.templateId, tpl.id))
      .orderBy(asc(templateFields.position)),
    db
      .select({ defaultTemplateId: userSettings.defaultTemplateId })
      .from(userSettings)
      .where(eq(userSettings.userId, userId))
      .limit(1),
  ]);

  return Response.json({
    template: {
      id: tpl.id,
      userId: tpl.userId,
      name: tpl.name,
      description: tpl.description,
      category: tpl.category,
      body: tpl.body as { markdown: string },
      pageSetup: tpl.pageSetup as TemplatePageSetup,
      starred: tpl.starred,
      isDefault: settingsRow?.defaultTemplateId === tpl.id,
      usageCount: tpl.usageCount,
      fields,
      updatedAt: tpl.updatedAt.toISOString(),
    },
  });
});

export const PATCH = withSession<RouteCtx>(async (req, ctx, session) => {
  const { id } = await ctx.params;
  if (!isValidUuid(id)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Template not found" } },
      { status: 404 },
    );
  }
  const userId = session.user.id;
  const body = await req.json().catch(() => ({}));
  const parsed = patchTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid template update" } },
      { status: 400 },
    );
  }

  const [existing] = await db
    .select()
    .from(templates)
    .where(
      and(
        eq(templates.id, id),
        or(isNull(templates.userId), eq(templates.userId, userId)),
      ),
    )
    .limit(1);

  if (!existing) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Template not found" } },
      { status: 404 },
    );
  }

  if (parsed.data.isDefault !== undefined) {
    await db
      .update(userSettings)
      .set({ defaultTemplateId: parsed.data.isDefault ? id : null })
      .where(eq(userSettings.userId, userId));
  }

  const updateData: Partial<typeof templates.$inferInsert> = {};
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
  if (parsed.data.description !== undefined)
    updateData.description = parsed.data.description;
  if (parsed.data.category !== undefined)
    updateData.category = parsed.data.category;
  if (parsed.data.body !== undefined) updateData.body = parsed.data.body;
  if (parsed.data.pageSetup !== undefined)
    updateData.pageSetup = parsed.data.pageSetup;
  if (parsed.data.starred !== undefined)
    updateData.starred = parsed.data.starred;

  if (Object.keys(updateData).length > 0) {
    await db.update(templates).set(updateData).where(eq(templates.id, id));
  }

  if (parsed.data.fields) {
    await db.delete(templateFields).where(eq(templateFields.templateId, id));
    for (let i = 0; i < parsed.data.fields.length; i++) {
      const f = parsed.data.fields[i];
      await db.insert(templateFields).values({
        templateId: id,
        key: f.key,
        label: f.label,
        fillFrom: f.fillFrom,
        required: f.required,
        position: i,
      });
    }
  }

  const [updated] = await db
    .select()
    .from(templates)
    .where(eq(templates.id, id))
    .limit(1);
  const fields = await db
    .select()
    .from(templateFields)
    .where(eq(templateFields.templateId, id))
    .orderBy(asc(templateFields.position));
  const [settingsRow] = await db
    .select({ defaultTemplateId: userSettings.defaultTemplateId })
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);

  return Response.json({
    template: {
      id: updated.id,
      userId: updated.userId,
      name: updated.name,
      description: updated.description,
      category: updated.category,
      body: updated.body as { markdown: string },
      pageSetup: updated.pageSetup as TemplatePageSetup,
      starred: updated.starred,
      isDefault: settingsRow?.defaultTemplateId === updated.id,
      usageCount: updated.usageCount,
      fields,
      updatedAt: updated.updatedAt.toISOString(),
    },
  });
});

export const DELETE = withSession<RouteCtx>(async (_req, ctx, session) => {
  const { id } = await ctx.params;
  if (!isValidUuid(id)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Template not found" } },
      { status: 404 },
    );
  }
  const deleted = await db
    .delete(templates)
    .where(and(eq(templates.id, id), eq(templates.userId, session.user.id)))
    .returning({ id: templates.id });

  if (deleted.length === 0) {
    return Response.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Only your own custom templates can be deleted.",
        },
      },
      { status: 403 },
    );
  }
  return Response.json({ deletedId: id });
});
