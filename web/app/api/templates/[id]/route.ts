import { and, asc, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { templateFields, templates, userSettings } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { releaseFiles, templateFileIds } from "@/lib/stored-files";
import { rewriteTemplate } from "@/lib/template-import";
import { templateDetail } from "@/lib/template-item";
import { setTemplateStar, starredTemplateIds } from "@/lib/template-stars";
import {
  templateFieldsSchema,
  templatePageSetupSchema,
} from "@/lib/template-schema";
import { isValidUuid } from "@/lib/utils";
import type { TemplateBody } from "@/types/template";

type RouteCtx = { params: Promise<{ id: string }> };

export const maxDuration = 120;

const patchTemplateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  category: z.enum(["essay", "lab_report", "report", "cover_page"]).optional(),
  body: z
    .object({
      markdown: z.string().max(1_000_000),
      hasContentSlot: z.boolean().optional(),
    })
    .optional(),
  pageSetup: templatePageSetupSchema.optional(),
  starred: z.boolean().optional(),
  isDefault: z.boolean().optional(),
  fields: templateFieldsSchema.optional(),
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

  const [fields, [settingsRow], stars] = await Promise.all([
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
    starredTemplateIds(userId),
  ]);

  return Response.json({
    template: await templateDetail(tpl, fields, {
      starred: stars.has(tpl.id),
      isDefault: settingsRow?.defaultTemplateId === tpl.id,
    }),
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

  // Built-in templates are shared by everyone: editing one saves the user's own copy
  const editsContent =
    parsed.data.name !== undefined ||
    parsed.data.description !== undefined ||
    parsed.data.category !== undefined ||
    parsed.data.body !== undefined ||
    parsed.data.pageSetup !== undefined ||
    parsed.data.fields !== undefined;
  let targetId = id;
  if (editsContent && existing.userId !== userId) {
    const [copy] = await db
      .insert(templates)
      .values({
        userId,
        name: existing.name,
        description: existing.description,
        category: existing.category,
        sourceFileId: null,
        docxFileId: null,
        body: existing.body,
        pageSetup: existing.pageSetup,
      })
      .returning({ id: templates.id });
    targetId = copy.id;
    if (!parsed.data.fields) {
      const original = await db
        .select()
        .from(templateFields)
        .where(eq(templateFields.templateId, id));
      if (original.length) {
        await db.insert(templateFields).values(
          original.map((f) => ({
            key: f.key,
            label: f.label,
            fillFrom: f.fillFrom,
            required: f.required,
            position: f.position,
            templateId: targetId,
          })),
        );
      }
    }
  }

  // Stars are per user, so built-in templates can be starred without changing them
  if (parsed.data.starred !== undefined) {
    await setTemplateStar(userId, targetId, parsed.data.starred);
  }

  if (parsed.data.isDefault !== undefined) {
    await db
      .update(userSettings)
      .set({ defaultTemplateId: parsed.data.isDefault ? targetId : null })
      .where(eq(userSettings.userId, userId));
  }

  const updateData: Partial<typeof templates.$inferInsert> = {};
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
  if (parsed.data.description !== undefined)
    updateData.description = parsed.data.description;
  if (parsed.data.category !== undefined)
    updateData.category = parsed.data.category;
  let replacedFileId: string | null = null;
  if (parsed.data.body !== undefined) {
    // Keep flags the upload set (like hasContentSlot) when the editor only sends markdown
    const before = existing.body as TemplateBody;
    const next: TemplateBody = { ...before, ...parsed.data.body };
    if (existing.docxFileId && next.markdown !== before.markdown) {
      try {
        const written = await rewriteTemplate(existing, next.markdown, userId);
        if (written) {
          next.hasContentSlot = written.hasContentSlot;
          updateData.docxFileId = written.docxFileId;
          updateData.layout = written.layout;
          // The upload itself stays as the source, also when it was the Word file
          if (existing.docxFileId !== existing.sourceFileId) {
            replacedFileId = existing.docxFileId;
          }
        }
      } catch (err) {
        console.error(
          `[templates] writing into the file of ${id} failed:`,
          err,
        );
        return Response.json(
          {
            error: {
              code: "SAVE_FAILED",
              message: "Could not write the changes into the template's file.",
            },
          },
          { status: 500 },
        );
      }
    }
    updateData.body = next;
  }
  if (parsed.data.pageSetup !== undefined)
    updateData.pageSetup = parsed.data.pageSetup;

  if (Object.keys(updateData).length > 0) {
    await db
      .update(templates)
      .set(updateData)
      .where(eq(templates.id, targetId));
  }

  if (replacedFileId) {
    await releaseFiles(userId, [replacedFileId]).catch(() => {});
  }

  if (parsed.data.fields) {
    await db
      .delete(templateFields)
      .where(eq(templateFields.templateId, targetId));
    for (let i = 0; i < parsed.data.fields.length; i++) {
      const f = parsed.data.fields[i];
      await db.insert(templateFields).values({
        templateId: targetId,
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
    .where(eq(templates.id, targetId))
    .limit(1);
  const fields = await db
    .select()
    .from(templateFields)
    .where(eq(templateFields.templateId, targetId))
    .orderBy(asc(templateFields.position));
  const [settingsRow] = await db
    .select({ defaultTemplateId: userSettings.defaultTemplateId })
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);

  return Response.json({
    template: await templateDetail(updated, fields, {
      starred: (await starredTemplateIds(userId)).has(updated.id),
      isDefault: settingsRow?.defaultTemplateId === updated.id,
    }),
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
    .returning();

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
  // The uploaded file, its Word copy and pictures no document uses go with it
  await releaseFiles(session.user.id, templateFileIds(deleted[0])).catch(
    (err) => {
      console.error(`[templates] files of ${id} were not removed:`, err);
    },
  );
  return Response.json({ deletedId: id });
});
