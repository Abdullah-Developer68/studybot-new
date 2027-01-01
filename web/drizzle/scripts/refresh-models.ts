import { eq } from "drizzle-orm";
import { models } from "@/drizzle/schema";
import { fetchOpenRouterModel } from "@/lib/models/openrouter";
import { FREE_EFFORTS } from "./model-catalog";
import { closeOwnerDb, ownerDb } from "./owner-db";

// Updates the reasoning columns of models that are already in the table.
// Run by hand; it never adds a model.
async function main() {
  const rows = await ownerDb.select().from(models).orderBy(models.id);

  for (const row of rows) {
    try {
      const upstream = await fetchOpenRouterModel(row.id);
      const efforts = upstream.reasoningEfforts;
      const free = efforts.filter((e) => FREE_EFFORTS.includes(e));
      // A default model must keep one free level: the lowest that still reasons
      const lowest = efforts.find((e) => e !== "none") ?? efforts[0];
      const fallback = lowest ? [lowest] : [];

      const next = {
        reasoningEfforts: efforts,
        freeReasoningEfforts: row.isDefault
          ? free.length > 0
            ? free
            : fallback
          : [],
        defaultReasoningEffort: upstream.defaultReasoningEffort,
        reasoningMandatory: upstream.reasoningMandatory,
      };
      const changed = Object.entries(next).some(
        ([key, value]) =>
          JSON.stringify(value) !==
          JSON.stringify(row[key as keyof typeof row]),
      );
      if (changed) {
        await ownerDb.update(models).set(next).where(eq(models.id, row.id));
      }
      console.log(
        `${changed ? "updated " : "same    "} ${row.id}: ${efforts.join(", ")}`,
      );
    } catch (error) {
      process.exitCode = 1;
      console.error(`failed   ${row.id}:`, error);
    }
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(closeOwnerDb);
