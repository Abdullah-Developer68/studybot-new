import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { aiScans } from "../assignments/ai-scans";
import { creditReasonEnum, ledgerKindEnum } from "../enums";
import { humanizeRuns } from "../assignments/humanize-runs";
import { messages } from "../chat/messages";
import { creditGrants } from "./credit-grants";
import { users } from "./users";

// Append-only history of credit changes; the deltas of a grant add up to its remaining
export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    grantId: uuid("grant_id")
      .notNull()
      .references(() => creditGrants.id, { onDelete: "cascade" }),
    kind: ledgerKindEnum("kind").notNull(),
    delta: integer("delta").notNull(),
    reason: creditReasonEnum("reason").notNull(),
    // Groups the reserve, release and settle rows of one request
    idempotencyKey: uuid("idempotency_key"),
    messageId: uuid("message_id").references(() => messages.id, {
      onDelete: "set null",
    }),
    scanId: uuid("scan_id").references(() => aiScans.id, {
      onDelete: "set null",
    }),
    humanizeRunId: uuid("humanize_run_id").references(() => humanizeRuns.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_credit_ledger_user_created").on(t.userId, t.createdAt),
    index("idx_credit_ledger_grant").on(t.grantId),
    // Stops a request from being reserved, released or settled twice
    uniqueIndex("uq_credit_ledger_request")
      .on(t.idempotencyKey, t.kind, t.grantId)
      .where(sql`${t.idempotencyKey} IS NOT NULL`),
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
