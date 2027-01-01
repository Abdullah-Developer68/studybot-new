import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";

export type AuthSession = NonNullable<
  Awaited<ReturnType<typeof auth.api.getSession>>
>;

// Cached per request, so a layout and its page share one lookup
export const getSession = cache(async () =>
  auth.api.getSession({ headers: await headers() }),
);

// For pages and layouts. Route Handlers use withSession instead.
export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session;
}
