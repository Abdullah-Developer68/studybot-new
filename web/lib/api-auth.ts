import "server-only";
import { headers } from "next/headers";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";

export type AuthSession = NonNullable<
  Awaited<ReturnType<typeof auth.api.getSession>>
>;

type AuthedHandler<Ctx> = (
  req: NextRequest,
  ctx: Ctx,
  session: AuthSession,
) => Promise<Response>;

export async function getServerSession() {
  return auth.api.getSession({ headers: await headers() });
}

// Wraps a Route Handler to enforce a valid Better Auth session
export function withSession<Ctx = unknown>(handler: AuthedHandler<Ctx>) {
  return async (req: NextRequest, ctx: Ctx) => {
    const session = await getServerSession();
    if (!session) {
      return Response.json(
        { error: { code: "UNAUTHORIZED", message: "Please sign in again." } },
        { status: 401 },
      );
    }
    return handler(req, ctx, session);
  };
}
