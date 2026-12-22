import { withSession } from "@/lib/api-auth";
import { imageResponse } from "@/lib/image-response";
import { isValidUuid } from "@/lib/utils";

type RouteCtx = { params: Promise<{ fileId: string }> };

// Shows a picture of the signed-in user's documents
export const GET = withSession<RouteCtx>(async (_req, ctx, session) => {
  const { fileId } = await ctx.params;
  if (!isValidUuid(fileId)) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Picture not found" } },
      { status: 404 },
    );
  }
  return imageResponse(fileId, session.user.id);
});
