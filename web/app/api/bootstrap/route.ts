import { desc, eq, isNull, or, sql } from "drizzle-orm";
import { db } from "@/drizzle";
import {
  assignments,
  chats,
  creditLedger,
  modelCapabilities,
  models,
  skills,
  templateFields,
  templates,
  userFavouriteModels,
  userSettings,
  users,
} from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { countDocWords } from "@/lib/document";
import { DEFAULT_FREE_MODEL_ID, FREE_LLM_MODELS } from "@/lib/openrouter";
import { ensureUserWorkspaceSeeded } from "@/lib/seed";
import type { AssignmentDoc } from "@/types/assignment";
import type { Capability, ProviderId } from "@/types/model";
import type { TemplatePageSetup } from "@/types/template";

const PLAN_LIMITS = {
  free: 200,
  pro: 2000,
  max: 6000,
} as const;

const PLAN_LABELS = {
  free: "Free",
  pro: "Pro",
  max: "Max",
} as const;

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const GET = withSession(async (_req, _ctx, session) => {
  const userId = session.user.id;
  await ensureUserWorkspaceSeeded(userId);

  const [
    [userRow],
    [settingsRow],
    ledgerRows,
    chatRows,
    skillRows,
    modelRows,
    capRows,
    favRows,
    templateRows,
    fieldRows,
    assignmentRows,
  ] = await Promise.all([
    db.select().from(users).where(eq(users.id, userId)).limit(1),
    db
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, userId))
      .limit(1),
    db
      .select({
        balance: sql<number>`coalesce(sum(${creditLedger.delta}), 0)::int`,
        used: sql<number>`coalesce(sum(case when ${creditLedger.delta} < 0 then -${creditLedger.delta} else 0 end), 0)::int`,
      })
      .from(creditLedger)
      .where(eq(creditLedger.userId, userId)),
    db
      .select()
      .from(chats)
      .where(eq(chats.userId, userId))
      .orderBy(desc(chats.pinnedAt), desc(chats.updatedAt)),
    db
      .select()
      .from(skills)
      .where(eq(skills.userId, userId))
      .orderBy(desc(skills.createdAt)),
    db.select().from(models).where(eq(models.isEnabled, true)),
    db.select().from(modelCapabilities),
    db
      .select({ modelId: userFavouriteModels.modelId })
      .from(userFavouriteModels)
      .where(eq(userFavouriteModels.userId, userId)),
    db
      .select()
      .from(templates)
      .where(or(isNull(templates.userId), eq(templates.userId, userId)))
      .orderBy(desc(templates.usageCount), desc(templates.updatedAt)),
    db.select().from(templateFields),
    db
      .select()
      .from(assignments)
      .where(eq(assignments.userId, userId))
      .orderBy(desc(assignments.updatedAt)),
  ]);

  if (!userRow) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "User not found" } },
      { status: 404 },
    );
  }

  const favSet = new Set(favRows.map((r) => r.modelId));
  const capsByModel = new Map<string, Capability[]>();
  for (const c of capRows) {
    const list = capsByModel.get(c.modelId) ?? [];
    list.push(c.capability as Capability);
    capsByModel.set(c.modelId, list);
  }

  const fieldsByTemplate = new Map<string, typeof fieldRows>();
  for (const f of fieldRows) {
    const list = fieldsByTemplate.get(f.templateId) ?? [];
    list.push(f);
    fieldsByTemplate.set(f.templateId, list);
  }

  const templateNameMap = new Map(templateRows.map((t) => [t.id, t.name]));
  const modelOrder = new Map(FREE_LLM_MODELS.map((m, idx) => [m.id, idx]));
  const orderedModelRows = [...modelRows].sort(
    (a, b) => (modelOrder.get(a.id) ?? 999) - (modelOrder.get(b.id) ?? 999),
  );
  const enabledModelIdSet = new Set(orderedModelRows.map((m) => m.id));
  const safeDefaultModelId =
    settingsRow?.defaultModelId &&
    enabledModelIdSet.has(settingsRow.defaultModelId)
      ? settingsRow.defaultModelId
      : (orderedModelRows[0]?.id ?? DEFAULT_FREE_MODEL_ID);
  const planTier = userRow.planTier;
  const creditsLimit = PLAN_LIMITS[planTier];
  const creditsUsed = ledgerRows[0]?.used ?? 0;
  const creditsBalance = Math.max(0, ledgerRows[0]?.balance ?? creditsLimit);

  return Response.json({
    user: {
      id: userRow.id,
      name: userRow.name,
      firstName: userRow.name.split(/\s+/)[0] || userRow.name,
      email: userRow.email,
      emailVerified: userRow.emailVerified,
      image: userRow.image,
      initials: getInitials(userRow.name),
      plan: PLAN_LABELS[planTier],
      planTier,
      billingInterval: userRow.billingInterval,
      creditsUsed,
      creditsLimit,
      creditsBalance,
    },
    settings: {
      theme: settingsRow?.theme ?? "system",
      compactSidebar: settingsRow?.compactSidebar ?? false,
      defaultModelId: safeDefaultModelId,
      defaultTemplateId: settingsRow?.defaultTemplateId ?? null,
      humanizerDefaults: (settingsRow?.humanizerDefaults as Record<
        string,
        unknown
      >) ?? {
        tone: "university",
        strength: "balanced",
        keepCitations: true,
      },
      exportDefaults: (settingsRow?.exportDefaults as Record<
        string,
        unknown
      >) ?? {
        defaultFormat: "docx",
        includePageNumbers: true,
      },
      notifications: (settingsRow?.notifications as Record<
        string,
        boolean
      >) ?? {
        scanComplete: true,
        creditAlerts: true,
        productUpdates: false,
      },
      privacy: (settingsRow?.privacy as Record<string, boolean>) ?? {
        zeroDataRetention: true,
        noTraining: true,
        saveHistory: true,
      },
    },
    chats: chatRows.map((c) => ({
      id: c.id,
      title: c.title,
      course: c.course,
      pinnedAt: c.pinnedAt ? c.pinnedAt.toISOString() : null,
      updatedAt: c.updatedAt.toISOString(),
    })),
    skills: skillRows.map((s) => ({
      id: s.id,
      name: s.name,
      command: s.command,
      description: s.instructions.split("\n")[0],
      instructions: s.instructions,
    })),
    models: orderedModelRows.map((m) => ({
      id: m.id,
      name: m.name,
      provider: m.provider as ProviderId,
      description: m.description,
      cost: m.costTier as 1 | 2 | 3,
      favourite: favSet.has(m.id),
      capabilities: capsByModel.get(m.id) ?? [],
      locked: m.minPlan === "max" && planTier !== "max",
    })),
    templates: templateRows.map((t) => ({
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
      fields: (fieldsByTemplate.get(t.id) ?? [])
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
    assignments: assignmentRows.map((a) => ({
      id: a.id,
      title: a.title,
      course: a.course,
      templateId: a.templateId,
      templateName: a.templateId
        ? (templateNameMap.get(a.templateId) ?? null)
        : null,
      fileFormat: a.fileFormat,
      status: a.status,
      aiScore: a.aiScore,
      wordCount: countDocWords(a.doc as AssignmentDoc),
      wordTarget: a.wordTarget,
      updatedAt: a.updatedAt.toISOString(),
    })),
  });
});
