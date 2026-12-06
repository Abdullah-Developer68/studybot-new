import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

// Polar webhooks, keyed by the webhook-id header so retries run once
export const webhookEvents = pgTable("webhook_events", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  payload: jsonb("payload").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
});
