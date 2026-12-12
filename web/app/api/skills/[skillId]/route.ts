import { and, eq } from "drizzle-orm";
import { db } from "@/drizzle";
import { skills } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { isValidUuid } from "@/lib/utils";

type RouteCtx = { params: Promise<{ skillId: string }> };

export const DELETE = withSession<RouteCtx>(async (_req, ctx, session) => {
  const { skillId } = await ctx.params;
  if (!isValidUuid(skillId)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Skill not found" } },
      { status: 404 },
    );
  }

  const deleted = await db
    .delete(skills)
    .where(and(eq(skills.id, skillId), eq(skills.userId, session.user.id)))
    .returning({ id: skills.id });

  if (deleted.length === 0) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Skill not found" } },
      { status: 404 },
    );
  }

  return Response.json({ deletedId: skillId });
});
