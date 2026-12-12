import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { creditLedger, users } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";

const planSchema = z.object({
  planTier: z.enum(["free", "pro", "max"]),
  billingInterval: z.enum(["month", "year"]).default("year"),
});

const PLAN_CREDITS = {
  free: 200,
  pro: 2000,
  max: 6000,
} as const;

export const POST = withSession(async (req, _ctx, session) => {
  const body = await req.json().catch(() => ({}));
  const parsed = planSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid plan selection" } },
      { status: 400 },
    );
  }

  await db
    .update(users)
    .set({
      planTier: parsed.data.planTier,
      billingInterval: parsed.data.billingInterval,
    })
    .where(eq(users.id, session.user.id));

  await db.insert(creditLedger).values({
    userId: session.user.id,
    delta: PLAN_CREDITS[parsed.data.planTier],
    reason: "monthly_grant",
  });

  return Response.json({
    ok: true,
    planTier: parsed.data.planTier,
    billingInterval: parsed.data.billingInterval,
    creditsLimit: PLAN_CREDITS[parsed.data.planTier],
  });
});
