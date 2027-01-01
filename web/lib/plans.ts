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
