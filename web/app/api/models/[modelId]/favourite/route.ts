import { and, eq } from "drizzle-orm";
import { db } from "@/drizzle";
import { models, userFavouriteModels } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { ensureSystemSeeded } from "@/lib/seed";

type RouteCtx = { params: Promise<{ modelId: string }> };

export const POST = withSession<RouteCtx>(async (_req, ctx, session) => {
  const { modelId } = await ctx.params;
  const userId = session.user.id;
  await ensureSystemSeeded();

  const [modelRow] = await db
    .select({ id: models.id })
    .from(models)
    .where(and(eq(models.id, modelId), eq(models.isEnabled, true)))
    .limit(1);

  if (!modelRow) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Model not found" } },
      { status: 404 },
    );
  }

  const existing = await db
    .select({ modelId: userFavouriteModels.modelId })
    .from(userFavouriteModels)
    .where(
      and(
        eq(userFavouriteModels.userId, userId),
        eq(userFavouriteModels.modelId, modelId),
      ),
    )
    .limit(1);

  if (existing.length > 0) {
    await db
      .delete(userFavouriteModels)
      .where(
        and(
          eq(userFavouriteModels.userId, userId),
          eq(userFavouriteModels.modelId, modelId),
        ),
      );
    return Response.json({ modelId, favourite: false });
  }

  await db
    .insert(userFavouriteModels)
    .values({ userId, modelId })
    .onConflictDoNothing();
  return Response.json({ modelId, favourite: true });
});
