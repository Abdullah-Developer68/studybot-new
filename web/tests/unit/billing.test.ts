import assert from "node:assert/strict";
import { test } from "node:test";
import { addMonths, currentPeriod } from "@/lib/billing-period";
import { maxRequestCredits } from "@/lib/chat/limits";
import { creditsForCost } from "@/lib/credit-cost";

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

test("1,000 credits are worth one dollar, rounded up", () => {
  assert.equal(creditsForCost(1), 1000);
  assert.equal(creditsForCost(0.007), 7);
  assert.equal(creditsForCost(0.0071), 8);
  assert.equal(creditsForCost(0.0000001), 1);
  assert.equal(creditsForCost(0), 1);
  // Muse Ember 1.1: 32k in and 16k out is $0.00784
  assert.equal(maxRequestCredits(0.07e-6, 0.35e-6), 8);
});

test("months end on the last day when the month is short", () => {
  assert.deepEqual(addMonths(day("2026-01-31"), 1), day("2026-02-28"));
  assert.deepEqual(addMonths(day("2026-12-15"), 1), day("2027-01-15"));
  assert.deepEqual(addMonths(day("2026-03-31"), -1), day("2026-02-28"));
});

test("free credits follow the calendar month", () => {
  assert.deepEqual(currentPeriod("free", null, day("2026-12-26")), {
    start: day("2026-12-01"),
    end: day("2027-01-01"),
  });
});

test("paid credits follow the billing date, also on yearly plans", () => {
  const now = day("2026-12-26");
  assert.deepEqual(currentPeriod("lite", day("2027-01-10"), now), {
    start: day("2026-12-10"),
    end: day("2027-01-10"),
  });
  assert.deepEqual(currentPeriod("pro", day("2027-08-10"), now), {
    start: day("2026-12-10"),
    end: day("2027-01-10"),
  });
  // Renewal webhook is late: the next month starts anyway
  assert.deepEqual(currentPeriod("lite", day("2026-12-20"), now), {
    start: day("2026-12-20"),
    end: day("2027-01-20"),
  });
});
