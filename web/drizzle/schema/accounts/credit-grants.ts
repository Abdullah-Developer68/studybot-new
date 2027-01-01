import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { grantSourceEnum } from "../enums";
import { users } from "./users";

// Credits given to a user. The balance is the sum of remaining on live grants.
export const creditGrants = pgTable(
  "credit_grants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    source: grantSourceEnum("source").notNull(),
    amount: integer("amount").notNull(),
    remaining: integer("remaining").notNull(),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    // Period end plus the plan's rollover months
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    // One plan grant per period, even when two requests race to create it
    uniqueIndex("uq_credit_grants_plan_period")
      .on(t.userId, t.periodStart)
      .where(sql`${t.source} = 'plan'`),
    index("idx_credit_grants_live")
      .on(t.userId, t.expiresAt)
      .where(sql`${t.remaining} > 0`),
    check(
      "ck_credit_grants_remaining",
      sql`${t.remaining} BETWEEN 0 AND ${t.amount}`,
    ),
  ],
);
