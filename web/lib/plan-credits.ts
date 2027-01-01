import type { PlanTier } from "@/types/plan";

// 1,000 credits = $1.00 of upstream cost.
// Kept apart from plans.ts so public pages can show the numbers too.
export const PLAN_CREDITS: Record<
  PlanTier,
  { monthly: number; rolloverMonths: number }
> = {
  free: { monthly: 150, rolloverMonths: 0 },
  lite: { monthly: 5_000, rolloverMonths: 1 },
  pro: { monthly: 10_000, rolloverMonths: 2 },
  ultra: { monthly: 50_000, rolloverMonths: 3 },
};
