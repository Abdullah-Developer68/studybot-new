import { sql } from "drizzle-orm";
import {
  boolean,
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
import { chats } from "./chats";
import { messageRoleEnum } from "../enums";
import { models } from "./models";
import { skills } from "../skills/skills";

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    chatId: uuid("chat_id")
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    role: messageRoleEnum("role").notNull(),
    // AI SDK UIMessage parts: text, tool calls, quiz output and source-url citations
    parts: jsonb("parts").notNull(),
    modelId: text("model_id").references(() => models.id, {
      onDelete: "restrict",
    }),
    skillId: uuid("skill_id").references(() => skills.id, {
      onDelete: "set null",
    }),
    humanized: boolean("humanized").notNull().default(false),
    // -1 thumbs down, 1 thumbs up, null no feedback
    feedback: smallint("feedback"),
    creditsUsed: integer("credits_used"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_messages_chat_created").on(t.chatId, t.createdAt),
    index("idx_messages_skill")
      .on(t.skillId)
      .where(sql`${t.skillId} IS NOT NULL`),
    check("ck_messages_feedback", sql`${t.feedback} IN (-1, 1)`),
  ],
);
