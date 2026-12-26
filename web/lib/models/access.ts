import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/drizzle";
import { models, userFavouriteModels } from "@/drizzle/schema";
import type { Model, ModelsResponse } from "@/types/model";
import type { PlanTier } from "@/types/plan";
import type { OpenRouterModel } from "./openrouter";
import {
  ALLOWED_PROVIDERS,
  allowedEfforts,
  defaultEffort,
  PROVIDERS,
  sortEfforts,
  type ReasoningConfig,
} from "./providers";

type ModelRow = typeof models.$inferSelect;

const TIER_ORDER: PlanTier[] = ["free", "lite", "pro", "ultra"];

const isAvailable = and(
  eq(models.isEnabled, true),
  inArray(models.provider, [...ALLOWED_PROVIDERS]),
);

export function isModelLockedForTier(
  model: Pick<ModelRow, "isDefault" | "minPlan">,
  tier: PlanTier,
) {
  if (tier === "free") return !model.isDefault;
  return TIER_ORDER.indexOf(model.minPlan) > TIER_ORDER.indexOf(tier);
}

export function reasoningConfig(
  model: Pick<
    ModelRow,
    "reasoningEfforts" | "freeReasoningEfforts" | "defaultReasoningEffort"
  >,
): ReasoningConfig {
  const reasoningEfforts = sortEfforts(model.reasoningEfforts);
  return {
    reasoningEfforts,
    freeReasoningEfforts: sortEfforts(model.freeReasoningEfforts),
    defaultReasoningEffort:
      reasoningEfforts.find((e) => e === model.defaultReasoningEffort) ?? null,
  };
}

// One enabled model from an allowed provider, or undefined
export async function getModel(id: string) {
  const [model] = await db
    .select()
    .from(models)
    .where(and(eq(models.id, id), isAvailable));
  return model;
}

// What one user sees in the model picker, with locks worked out on the server
export async function listModels(
  userId: string,
  tier: PlanTier,
): Promise<ModelsResponse> {
  const rows = await db
    .select({ model: models, favouriteId: userFavouriteModels.modelId })
    .from(models)
    .leftJoin(
      userFavouriteModels,
      and(
        eq(userFavouriteModels.modelId, models.id),
        eq(userFavouriteModels.userId, userId),
      ),
    )
    .where(isAvailable)
    .orderBy(desc(models.releasedAt), models.id);

  // Until the user stars something, the default model is their only favourite
  const hasFavourites = rows.some((row) => row.favouriteId !== null);

  const list = rows.map(({ model, favouriteId }): Model => {
    const config = reasoningConfig(model);
    const allowed = allowedEfforts(config, tier);
    const locked = isModelLockedForTier(model, tier);
    return {
      id: model.id,
      name: model.name,
      provider: model.provider,
      favourite: hasFavourites ? favouriteId !== null : model.isDefault,
      locked,
      isDefault: model.isDefault,
      reasoningOptions: config.reasoningEfforts.map((level) => ({
        level,
        locked: locked || !allowed.includes(level),
      })),
      defaultReasoningEffort: defaultEffort(config, tier),
      reasoningMandatory: model.reasoningMandatory,
    };
  });

  return {
    providers: PROVIDERS.filter((p) => list.some((m) => m.provider === p.id)),
    models: list,
    defaultModelId: list.find((m) => m.isDefault)?.id ?? null,
  };
}

// Stars or unstars a model the user is allowed to use
export async function setFavourite(
  userId: string,
  modelId: string,
  favourite: boolean,
) {
  await db.transaction(async (tx) => {
    // One change at a time per user, so the first-write check below is safe
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`favourites:${userId}`}, 0))`,
    );

    const [existing] = await tx
      .select({ modelId: userFavouriteModels.modelId })
      .from(userFavouriteModels)
      .where(eq(userFavouriteModels.userId, userId))
      .limit(1);

    // The default star is only implied until now, so save it with the first change
    if (!existing) {
      const defaults = await tx
        .select({ id: models.id })
        .from(models)
        .where(and(isAvailable, eq(models.isDefault, true)));
      if (defaults.length > 0) {
        await tx
          .insert(userFavouriteModels)
          .values(defaults.map((model) => ({ userId, modelId: model.id })))
          .onConflictDoNothing();
      }
    }

    if (favourite) {
      await tx
        .insert(userFavouriteModels)
        .values({ userId, modelId })
        .onConflictDoNothing();
    } else {
      await tx
        .delete(userFavouriteModels)
        .where(
          and(
            eq(userFavouriteModels.userId, userId),
            eq(userFavouriteModels.modelId, modelId),
          ),
        );
    }
  });
}

// Saves OpenRouter's current reasoning levels on the model row
export async function persistHeal(modelId: string, fresh: OpenRouterModel) {
  const efforts = sql.param(fresh.reasoningEfforts);
  await db.execute(
    sql`SELECT public.heal_model_reasoning(${modelId}, ${efforts}::text[], ${fresh.defaultReasoningEffort}, ${fresh.reasoningMandatory})`,
  );
  console.warn(
    `[models] Healed ${modelId}: now ${fresh.reasoningEfforts.join(", ") || "no levels"}`,
  );
}
