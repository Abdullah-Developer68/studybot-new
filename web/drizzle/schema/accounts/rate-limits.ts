import { bigint, integer, pgTable, text, uuid } from "drizzle-orm/pg-core";

// Better Auth's own limits for sign-in and sign-up; app limits live in Upstash
export const rateLimits = pgTable("rate_limits", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});
