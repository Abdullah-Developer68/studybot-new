import { sql } from "drizzle-orm";
import { index, integer, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import { aiScans } from "../assignments/ai-scans";
import { creditReasonEnum } from "../enums";
import { humanizeRuns } from "../assignments/humanize-runs";
import { messages } from "../chat/messages";
import { users } from "./users";

// One row per credit change; the balance is the sum of delta
export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    delta: integer("delta").notNull(),
    reason: creditReasonEnum("reason").notNull(),
    messageId: uuid("message_id").references(() => messages.id, {
      onDelete: "set null",
    }),
    scanId: uuid("scan_id").references(() => aiScans.id, {
      onDelete: "set null",
    }),
    humanizeRunId: uuid("humanize_run_id").references(() => humanizeRuns.id, {
      onDelete: "set null",
    }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_credit_ledger_user_created").on(t.userId, t.createdAt),
    // Partial indexes keep set-null deletes fast without indexing every row
    index("idx_credit_ledger_message")
      .on(t.messageId)
      .where(sql`${t.messageId} IS NOT NULL`),
    index("idx_credit_ledger_scan")
      .on(t.scanId)
      .where(sql`${t.scanId} IS NOT NULL`),
    index("idx_credit_ledger_humanize_run")
      .on(t.humanizeRunId)
      .where(sql`${t.humanizeRunId} IS NOT NULL`),
  ],
);
