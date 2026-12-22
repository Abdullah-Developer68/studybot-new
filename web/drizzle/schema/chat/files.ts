import {
  bigint,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { fileKindEnum, parseStatusEnum } from "../enums";
import { messages } from "./messages";
import { users } from "../accounts/users";

export const files = pgTable(
  "files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    messageId: uuid("message_id").references(() => messages.id, {
      onDelete: "set null",
    }),
    kind: fileKindEnum("kind").notNull(),
    name: text("name").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    // Path of the raw file in the Supabase Storage "chat-uploads" bucket
    r2Key: text("r2_key").notNull().unique(),
    // Markdown from officeparser (documents and PDFs only)
    extractedText: text("extracted_text"),
    parseStatus: parseStatusEnum("parse_status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_files_user_created").on(t.userId, t.createdAt),
    index("idx_files_message").on(t.messageId),
  ],
);
