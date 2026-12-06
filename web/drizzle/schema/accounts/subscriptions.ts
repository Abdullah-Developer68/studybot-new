import { boolean, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import { subStatusEnum } from "../enums";
import { plans } from "./plans";
import { users } from "./users";

// Mirrors Polar's Subscription object; tier and interval come from plans
export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  polarSubscriptionId: uuid("polar_subscription_id").notNull().unique(),
  polarProductId: uuid("polar_product_id")
    .notNull()
    .references(() => plans.polarProductId, { onDelete: "restrict" }),
  status: subStatusEnum("status").notNull(),
  currentPeriodEnd: timestamp("current_period_end", {
    withTimezone: true,
  }).notNull(),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  canceledAt: timestamp("canceled_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
