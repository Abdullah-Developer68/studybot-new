import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { assignments } from "../assignments/assignments";
import { chats } from "../chat/chats";
import { users } from "../accounts/users";

// Public read-only share links for either a chat or an assignment
export const shareLinks = pgTable(
  "share_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    token: text("token").notNull().unique(),
    chatId: uuid("chat_id").references(() => chats.id, { onDelete: "cascade" }),
    assignmentId: uuid("assignment_id").references(() => assignments.id, {
      onDelete: "cascade",
    }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_share_links_chat").on(t.chatId),
    index("idx_share_links_assignment").on(t.assignmentId),
    index("idx_share_links_created_by").on(t.createdBy),
    check(
      "ck_share_links_one_target",
      sql`(${t.chatId} IS NOT NULL) <> (${t.assignmentId} IS NOT NULL)`,
    ),
  ],
);
