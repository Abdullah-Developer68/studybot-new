import { and, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { models, templates, userSettings, users } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { ensureSystemSeeded } from "@/lib/seed";

const patchSettingsSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  image: z.string().max(500).nullable().optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
  compactSidebar: z.boolean().optional(),
  defaultModelId: z.string().nullable().optional(),
  defaultTemplateId: z.string().uuid().nullable().optional(),
  humanizerDefaults: z
    .object({
      tone: z.string(),
      strength: z.enum(["quality", "balanced", "more_human"]),
      keepCitations: z.boolean(),
    })
    .optional(),
  exportDefaults: z
    .object({
      defaultFormat: z.enum(["docx", "pdf"]),
      includePageNumbers: z.boolean(),
    })
    .optional(),
  notifications: z
    .object({
      scanComplete: z.boolean(),
      creditAlerts: z.boolean(),
      productUpdates: z.boolean(),
    })
    .optional(),
  privacy: z
    .object({
      zeroDataRetention: z.boolean(),
      noTraining: z.boolean(),
      saveHistory: z.boolean(),
    })
    .optional(),
});

export const PATCH = withSession(async (req, _ctx, session) => {
  const userId = session.user.id;
  const body = await req.json().catch(() => ({}));
  const parsed = patchSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid settings payload" } },
      { status: 400 },
    );
  }

  if (parsed.data.defaultModelId) {
    await ensureSystemSeeded();
    const [modelRow] = await db
      .select({ id: models.id })
      .from(models)
      .where(
        and(
          eq(models.id, parsed.data.defaultModelId),
          eq(models.isEnabled, true),
        ),
      )
      .limit(1);
    if (!modelRow) {
      return Response.json(
        { error: { code: "BAD_REQUEST", message: "Unknown default model" } },
        { status: 400 },
      );
    }
  }

  if (parsed.data.defaultTemplateId) {
    const [tplRow] = await db
      .select({ id: templates.id })
      .from(templates)
      .where(
        and(
          eq(templates.id, parsed.data.defaultTemplateId),
          or(isNull(templates.userId), eq(templates.userId, userId)),
        ),
      )
      .limit(1);
    if (!tplRow) {
      return Response.json(
        { error: { code: "BAD_REQUEST", message: "Unknown default template" } },
        { status: 400 },
      );
    }
  }

  if (parsed.data.name !== undefined || parsed.data.image !== undefined) {
    const userPatch: Partial<typeof users.$inferInsert> = {};
    if (parsed.data.name !== undefined) userPatch.name = parsed.data.name;
    if (parsed.data.image !== undefined) userPatch.image = parsed.data.image;
    await db.update(users).set(userPatch).where(eq(users.id, userId));
  }

  const settingsPatch: Partial<typeof userSettings.$inferInsert> = {};
  if (parsed.data.theme !== undefined) settingsPatch.theme = parsed.data.theme;
  if (parsed.data.compactSidebar !== undefined)
    settingsPatch.compactSidebar = parsed.data.compactSidebar;
  if (parsed.data.defaultModelId !== undefined)
    settingsPatch.defaultModelId = parsed.data.defaultModelId;
  if (parsed.data.defaultTemplateId !== undefined)
    settingsPatch.defaultTemplateId = parsed.data.defaultTemplateId;
  if (parsed.data.humanizerDefaults !== undefined)
    settingsPatch.humanizerDefaults = parsed.data.humanizerDefaults;
  if (parsed.data.exportDefaults !== undefined)
    settingsPatch.exportDefaults = parsed.data.exportDefaults;
  if (parsed.data.notifications !== undefined)
    settingsPatch.notifications = parsed.data.notifications;
  if (parsed.data.privacy !== undefined)
    settingsPatch.privacy = parsed.data.privacy;

  if (Object.keys(settingsPatch).length > 0) {
    await db
      .insert(userSettings)
      .values({ userId, ...settingsPatch })
      .onConflictDoUpdate({
        target: userSettings.userId,
        set: settingsPatch,
      });
  }

  return Response.json({ ok: true });
});

export const DELETE = withSession(async (_req, _ctx, session) => {
  await db.delete(users).where(eq(users.id, session.user.id));
  return Response.json({ deleted: true });
});
