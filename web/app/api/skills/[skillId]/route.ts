import { and, eq } from "drizzle-orm";
import { db } from "@/drizzle";
import { skills } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";

type RouteCtx = { params: Promise<{ skillId: string }> };

export const DELETE = withSession<RouteCtx>(async (_req, ctx, session) => {
  const { skillId } = await ctx.params;
  await db
    .delete(skills)
    .where(and(eq(skills.id, skillId), eq(skills.userId, session.user.id)));
  return Response.json({ deletedId: skillId });
});
