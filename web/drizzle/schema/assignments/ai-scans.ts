import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { assignments } from "./assignments";

// Stores AI detection scan results (Sapling REST API)
export const aiScans = pgTable(
  "ai_scans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    provider: text("provider").notNull().default("sapling"),
    zerogptId: text("zerogpt_id").unique(),
    aiPct: numeric("ai_pct", {
      precision: 5,
      scale: 2,
      mode: "number",
    }).notNull(),
    mixedPct: numeric("mixed_pct", {
      precision: 5,
      scale: 2,
      mode: "number",
    })
      .notNull()
      .default(0),
    humanPct: numeric("human_pct", {
      precision: 5,
      scale: 2,
      mode: "number",
    })
      .notNull()
      .default(100),
    verdict: text("verdict").notNull().default("human"),
    textWords: integer("text_words").notNull(),
    aiWords: integer("ai_words").notNull(),
    feedback: text("feedback").notNull(),
    flaggedSentences: jsonb("flagged_sentences").notNull(),
    sentences: jsonb("sentences").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_ai_scans_assignment_created").on(t.assignmentId, t.createdAt),
    check("ck_ai_scans_ai_pct", sql`${t.aiPct} BETWEEN 0 AND 100`),
  ],
);
