import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { chats } from "../chat/chats";
import { assignmentStatusEnum } from "../enums";
import { templates } from "../templates/templates";
import { users } from "../accounts/users";

export const assignments = pgTable(
  "assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Set when the assignment was made from a chat
    chatId: uuid("chat_id").references(() => chats.id, {
      onDelete: "set null",
    }),
    templateId: uuid("template_id").references(() => templates.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    course: text("course"),
    fileFormat: text("file_format").notNull().default("docx"),
    doc: jsonb("doc").notNull(),
    status: assignmentStatusEnum("status").notNull().default("draft"),
    // Latest scan score, cached for the library table
    aiScore: smallint("ai_score"),
    fieldValues: jsonb("field_values")
      .notNull()
      .default(sql`'{}'::jsonb`),
    wordTarget: integer("word_target"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("idx_assignments_user_updated").on(t.userId, t.updatedAt),
    index("idx_assignments_chat").on(t.chatId),
    index("idx_assignments_template").on(t.templateId),
    check("ck_assignments_ai_score", sql`${t.aiScore} BETWEEN 0 AND 100`),
    index("idx_assignments_title_trgm").using(
      "gin",
      sql`${t.title} gin_trgm_ops`,
    ),
  ],
);
