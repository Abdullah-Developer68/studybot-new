import { boolean, pgTable, smallint, text } from "drizzle-orm/pg-core";
import { planTierEnum } from "../enums";

export const models = pgTable("models", {
  id: text("id").primaryKey(),
  provider: text("provider").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  openrouterId: text("openrouter_id").notNull().default(""),
  costTier: smallint("cost_tier").notNull(),
  minPlan: planTierEnum("min_plan").notNull().default("free"),
  isEnabled: boolean("is_enabled").notNull().default(true),
});
