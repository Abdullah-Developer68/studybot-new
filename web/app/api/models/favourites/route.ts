import { z } from "zod";
import { withSession } from "@/lib/api-auth";
import { apiError } from "@/lib/api-error";
import {
  getModel,
  isModelLockedForTier,
  setFavourite,
} from "@/lib/models/access";
import { getUserPlan } from "@/lib/plans";
import { checkLimit, limiters } from "@/lib/rate-limit";

const bodySchema = z.object({
  modelId: z.string().min(1).max(200),
  favourite: z.boolean(),
});

export const POST = withSession(async (req, _ctx, { user }) => {
  const limited = await checkLimit(limiters.api, user.id);
  if (limited) return limited;

  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return apiError(400, "BAD_REQUEST", "Send a modelId and favourite.");
  }
  const { modelId, favourite } = body.data;

  const [model, plan] = await Promise.all([
    getModel(modelId),
    getUserPlan(user.id),
  ]);
  if (!model) {
    return apiError(404, "MODEL_NOT_FOUND", "This model is not available.");
  }
  if (isModelLockedForTier(model, plan.tier)) {
    return apiError(
      403,
      "MODEL_LOCKED",
      "Upgrade your plan to use this model.",
    );
  }

  await setFavourite(user.id, modelId, favourite);
  return Response.json({ modelId, favourite });
});
