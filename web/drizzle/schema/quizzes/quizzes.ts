import { pgTable, smallint, text, uuid } from "drizzle-orm/pg-core";
import { messages } from "../chat/messages";

export const quizzes = pgTable("quizzes", {
  id: uuid("id").primaryKey().defaultRandom(),
  messageId: uuid("message_id")
    .notNull()
    .unique()
    .references(() => messages.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  questionCount: smallint("question_count").notNull(),
});
