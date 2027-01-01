import { withSession } from "@/lib/api-auth";
import { listModels } from "@/lib/models/access";
import { getUserPlan } from "@/lib/plans";
import { checkLimit, limiters } from "@/lib/rate-limit";

export const GET = withSession(async (_req, _ctx, { user }) => {
  const limited = await checkLimit(limiters.api, user.id);
  if (limited) return limited;

  const { tier } = await getUserPlan(user.id);
  return Response.json(await listModels(user.id, tier));
});
