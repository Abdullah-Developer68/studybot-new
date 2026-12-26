import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/drizzle";
import { plans, subscriptions } from "@/drizzle/schema";
import type { PlanTier } from "@/types/plan";

export type UserPlan = {
  tier: PlanTier;
  // End of the paid billing period; null on the free plan
  periodEnd: Date | null;
};

// 1,000 credits = $1.00 of upstream cost
export const PLAN_CREDITS: Record<
  PlanTier,
  { monthly: number; rolloverMonths: number }
> = {
  free: { monthly: 150, rolloverMonths: 0 },
  lite: { monthly: 5_000, rolloverMonths: 1 },
  pro: { monthly: 10_000, rolloverMonths: 2 },
  ultra: { monthly: 50_000, rolloverMonths: 3 },
};

// Read live on every request, so plan changes apply at once.
// Keep the statuses in step with is_model_allowed_for_user() in the migrations.
export async function getUserPlan(userId: string): Promise<UserPlan> {
  const [row] = await db
    .select({ tier: plans.tier, periodEnd: subscriptions.currentPeriodEnd })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.polarProductId, subscriptions.polarProductId))
    .where(
      and(
        eq(subscriptions.userId, userId),
        inArray(subscriptions.status, ["active", "trialing"]),
      ),
    );
  return row ?? { tier: "free", periodEnd: null };
}
