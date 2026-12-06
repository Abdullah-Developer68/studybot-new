import { sql } from "drizzle-orm";
import { check, pgTable, unique, uuid } from "drizzle-orm/pg-core";
import { billingIntervalEnum, planTierEnum } from "../enums";

// One row per paid Polar product; free users have no product
export const plans = pgTable(
  "plans",
  {
    polarProductId: uuid("polar_product_id").primaryKey(),
    tier: planTierEnum("tier").notNull(),
    interval: billingIntervalEnum("interval").notNull(),
  },
  (t) => [
    unique("uq_plans_tier_interval").on(t.tier, t.interval),
    check("ck_plans_paid_tier", sql`${t.tier} <> 'free'`),
  ],
);
