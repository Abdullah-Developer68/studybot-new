import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { assignments } from "./assignments";
import { humanizeReadabilityEnum, humanizeStrengthEnum } from "../enums";

// Options sent to the humanizer endpoint, and the passages it rewrote
export const humanizeRuns = pgTable(
  "humanize_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    provider: text("provider").notNull().default("sapling"),
    readability: humanizeReadabilityEnum("readability").notNull(),
    purpose: text("purpose").notNull(),
    strength: humanizeStrengthEnum("strength").notNull(),
    zerogptModel: text("zerogpt_model").notNull(),
    keepCitations: boolean("keep_citations").notNull().default(true),
    passages: jsonb("passages").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_humanize_runs_assignment_created").on(
      t.assignmentId,
      t.createdAt,
    ),
  ],
);
