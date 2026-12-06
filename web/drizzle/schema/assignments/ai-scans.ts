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

// Stores ZeroGPT's detectText response for one scan
export const aiScans = pgTable(
  "ai_scans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    zerogptId: text("zerogpt_id").unique(),
    aiPct: numeric("ai_pct", {
      precision: 5,
      scale: 2,
      mode: "number",
    }).notNull(),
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
