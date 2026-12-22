import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/drizzle";
import { templateStars } from "@/drizzle/schema";

// Ids of the templates this user starred
export async function starredTemplateIds(userId: string): Promise<Set<string>> {
  const rows = await db
    .select({ templateId: templateStars.templateId })
    .from(templateStars)
    .where(eq(templateStars.userId, userId));
  return new Set(rows.map((r) => r.templateId));
}

export async function setTemplateStar(
  userId: string,
  templateId: string,
  starred: boolean,
) {
  if (starred) {
    await db
      .insert(templateStars)
      .values({ userId, templateId })
      .onConflictDoNothing();
  } else {
    await db
      .delete(templateStars)
      .where(
        and(
          eq(templateStars.userId, userId),
          eq(templateStars.templateId, templateId),
        ),
      );
  }
}
