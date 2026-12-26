import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { planTierEnum } from "../enums";

export const models = pgTable(
  "models",
  {
    // OpenRouter model slug, e.g. meta/muse-ember-1.1
    id: text("id").primaryKey(),
    provider: text("provider").notNull(),
    name: text("name").notNull(),
    costTier: smallint("cost_tier").notNull(),
    reserveCredits: integer("reserve_credits").notNull(),
    minPlan: planTierEnum("min_plan").notNull().default("lite"),
    isDefault: boolean("is_default").notNull().default(false),
    isEnabled: boolean("is_enabled").notNull().default(true),
    reasoningEfforts: text("reasoning_efforts")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    freeReasoningEfforts: text("free_reasoning_efforts")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    defaultReasoningEffort: text("default_reasoning_effort"),
    reasoningMandatory: boolean("reasoning_mandatory").notNull().default(false),
    releasedAt: timestamp("released_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_models_enabled_provider")
      .on(t.provider, t.releasedAt)
      .where(sql`${t.isEnabled} = true`),
    check(
      "ck_models_provider",
      sql`${t.provider} IN ('openai', 'anthropic', 'gemini', 'deepseek', 'meta')`,
    ),
    check(
      "ck_models_default_free",
      sql`${t.isDefault} = (${t.minPlan} = 'free')`,
    ),
    check("ck_models_reserve_credits", sql`${t.reserveCredits} > 0`),
    check(
      "ck_models_reasoning_efforts",
      sql`${t.reasoningEfforts} <@ ARRAY['none','minimal','low','medium','high','xhigh','max']::text[] AND array_position(${t.reasoningEfforts}, NULL) IS NULL`,
    ),
    check(
      "ck_models_free_reasoning",
      sql`${t.freeReasoningEfforts} <@ ${t.reasoningEfforts} AND array_position(${t.freeReasoningEfforts}, NULL) IS NULL AND (${t.isDefault} = (cardinality(${t.freeReasoningEfforts}) > 0) OR cardinality(${t.reasoningEfforts}) = 0)`,
    ),
    check(
      "ck_models_default_reasoning",
      sql`${t.defaultReasoningEffort} IS NULL OR ${t.defaultReasoningEffort} = ANY(${t.reasoningEfforts})`,
    ),
  ],
);
