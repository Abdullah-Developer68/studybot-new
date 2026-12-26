import "server-only";
import type { NextRequest } from "next/server";
import { apiError } from "@/lib/api-error";
import { getSession, type AuthSession } from "@/lib/auth-server";

type Handler<Ctx> = (
  req: NextRequest,
  ctx: Ctx,
  session: AuthSession,
) => Promise<Response>;

// Wraps a Route Handler so it only runs for signed-in users
export function withSession<Ctx>(handler: Handler<Ctx>) {
  return async (req: NextRequest, ctx: Ctx) => {
    const session = await getSession();
    if (!session) {
      return apiError(401, "UNAUTHORIZED", "Please sign in again.");
    }
    return handler(req, ctx, session);
  };
}
