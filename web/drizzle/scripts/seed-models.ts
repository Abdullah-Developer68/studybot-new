import { eq, sql } from "drizzle-orm";
import { modelCapabilities, models } from "@/drizzle/schema";
import { maxRequestCredits } from "@/lib/chat/limits";
import { fetchOpenRouterModel } from "@/lib/models/openrouter";
import { FREE_EFFORTS, MODEL_CATALOG } from "./model-catalog";
import { closeOwnerDb, ownerDb } from "./owner-db";

// Adds or updates every model in model-catalog.ts. Safe to run again.
// It never touches is_enabled, so a retired model stays retired.

// 1 = cheapest, 3 = most expensive, by output price per million tokens
function costTier(completionPrice: number) {
  const perMillion = completionPrice * 1_000_000;
  if (perMillion <= 1.5) return 1;
  return perMillion <= 10 ? 2 : 3;
}

async function main() {
  // Read everything first, so a failed lookup changes nothing
  const entries = await Promise.all(
    MODEL_CATALOG.map(async (entry) => ({
      entry,
      upstream: await fetchOpenRouterModel(entry.id),
    })),
  );

  await ownerDb.transaction(async (tx) => {
    for (const { entry, upstream } of entries) {
      const isDefault = entry.minPlan === "free";
      const details = {
        provider: entry.provider,
        name: entry.name ?? upstream.name,
        costTier: costTier(upstream.completionPrice),
        reserveCredits: maxRequestCredits(
          upstream.promptPrice,
          upstream.completionPrice,
        ),
        minPlan: entry.minPlan,
        isDefault,
        reasoningEfforts: upstream.reasoningEfforts,
        freeReasoningEfforts: isDefault
          ? upstream.reasoningEfforts.filter((e) => FREE_EFFORTS.includes(e))
          : [],
        defaultReasoningEffort: upstream.defaultReasoningEffort,
        reasoningMandatory: upstream.reasoningMandatory,
        releasedAt: upstream.releasedAt,
      };
      await tx
        .insert(models)
        .values({ id: entry.id, ...details })
        .onConflictDoUpdate({ target: models.id, set: details });

      const capabilities = [
        ...(upstream.inputModalities.includes("image") ? ["vision"] : []),
        ...(upstream.inputModalities.includes("file") ? ["files"] : []),
        ...(upstream.supportsReasoning ? ["reasoning"] : []),
      ];
      await tx
        .delete(modelCapabilities)
        .where(eq(modelCapabilities.modelId, entry.id));
      if (capabilities.length > 0) {
        await tx.insert(modelCapabilities).values(
          capabilities.map((capability) => ({
            modelId: entry.id,
            capability,
          })),
        );
      }
    }
  });

  const [{ total }] = await ownerDb
    .select({ total: sql<number>`count(*)::int` })
    .from(models);
  console.log(`Saved ${entries.length} models, ${total} in the table`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(closeOwnerDb);
