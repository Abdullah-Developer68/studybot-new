import { sql } from "drizzle-orm";
import {
  check,
  jsonb,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { quizzes } from "./quizzes";

export const quizQuestions = pgTable(
  "quiz_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quizId: uuid("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
    prompt: text("prompt").notNull(),
    options: jsonb("options").notNull(),
    correctIndex: smallint("correct_index").notNull(),
    explanation: text("explanation").notNull(),
  },
  (t) => [
    uniqueIndex("uq_quiz_questions_quiz_position").on(t.quizId, t.position),
    check("ck_quiz_questions_correct_index", sql`${t.correctIndex} >= 0`),
  ],
);
