import "server-only";
import { desc, inArray } from "drizzle-orm";
import { db } from "@/drizzle";
import { aiScans } from "@/drizzle/schema";

// Mixed % from each assignment's latest scan, so list rings show the real split
export async function latestMixedPctByAssignment(
  assignmentIds: string[],
): Promise<Map<string, number>> {
  if (assignmentIds.length === 0) return new Map();
  const rows = await db
    .selectDistinctOn([aiScans.assignmentId], {
      assignmentId: aiScans.assignmentId,
      mixedPct: aiScans.mixedPct,
    })
    .from(aiScans)
    .where(inArray(aiScans.assignmentId, assignmentIds))
    .orderBy(aiScans.assignmentId, desc(aiScans.createdAt));
  return new Map(rows.map((r) => [r.assignmentId, Math.round(r.mixedPct)]));
}
