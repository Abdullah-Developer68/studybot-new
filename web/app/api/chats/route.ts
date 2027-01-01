import { withSession } from "@/lib/api-auth";
import { listThreads } from "@/lib/chat/store";
import { checkLimit, limiters } from "@/lib/rate-limit";

export const GET = withSession(async (_req, _ctx, { user }) => {
  const limited = await checkLimit(limiters.api, user.id);
  if (limited) return limited;

  return Response.json(await listThreads(user.id));
});
