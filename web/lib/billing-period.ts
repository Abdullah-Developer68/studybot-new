import type { PlanTier } from "@/types/plan";

// Adds calendar months in UTC; 31 Jan plus one month is the last day of Feb
export function addMonths(date: Date, months: number) {
  const result = new Date(date);
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return result;
}

// The month that credits are granted for right now.
// Free: the calendar month. Paid: monthly steps counted from the end of the
// billing period, so yearly plans also get credits every month.
export function currentPeriod(
  tier: PlanTier,
  periodEnd: Date | null,
  now: Date,
) {
  if (tier === "free" || !periodEnd) {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth()));
    return { start, end: addMonths(start, 1) };
  }

  let step = 0;
  while (addMonths(periodEnd, step) <= now) step += 1;
  while (addMonths(periodEnd, step - 1) > now) step -= 1;
  return {
    start: addMonths(periodEnd, step - 1),
    end: addMonths(periodEnd, step),
  };
}
