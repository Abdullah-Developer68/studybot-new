import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/drizzle";
import { assignments, templates } from "@/drizzle/schema";
import { latestMixedPctByAssignment } from "@/lib/scan-summary";
import type { AssignmentDoc, AssignmentSummary } from "@/types/assignment";
import { countDocWords } from "@/lib/word-count";

// A user's assignments (all, or the given ones), newest first. The saved layout of imported files is
// large and not needed here, so it isn't read.
export async function listAssignments(
  userId: string,
  ids?: string[],
): Promise<AssignmentSummary[]> {
  if (ids && !ids.length) return [];
  const rows = await db
    .select({
      id: assignments.id,
      title: assignments.title,
      course: assignments.course,
      templateId: assignments.templateId,
      templateName: templates.name,
      fileFormat: assignments.fileFormat,
      status: assignments.status,
      aiScore: assignments.aiScore,
      doc: assignments.doc,
      wordTarget: assignments.wordTarget,
      updatedAt: assignments.updatedAt,
    })
    .from(assignments)
    .leftJoin(templates, eq(templates.id, assignments.templateId))
    .where(
      and(
        eq(assignments.userId, userId),
        ids ? inArray(assignments.id, ids) : undefined,
      ),
    )
    .orderBy(desc(assignments.updatedAt));
  const mixed = await latestMixedPctByAssignment(rows.map((a) => a.id));
  return rows.map(({ doc, updatedAt, ...row }) => ({
    ...row,
    mixedScore: mixed.get(row.id) ?? null,
    wordCount: countDocWords(doc as AssignmentDoc),
    updatedAt: updatedAt.toISOString(),
  }));
}
