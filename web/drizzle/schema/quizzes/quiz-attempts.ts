import { sql } from "drizzle-orm";
import {
  index,
  jsonb,
  pgTable,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { quizzes } from "./quizzes";
import { users } from "../accounts/users";

// One attempt per student per quiz, updated as they answer
export const quizAttempts = pgTable(
  "quiz_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quizId: uuid("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    answers: jsonb("answers")
      .notNull()
      .default(sql`'{}'::jsonb`),
    correctCount: smallint("correct_count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("uq_quiz_attempts_quiz_user").on(t.quizId, t.userId),
    index("idx_quiz_attempts_user").on(t.userId),
  ],
);
