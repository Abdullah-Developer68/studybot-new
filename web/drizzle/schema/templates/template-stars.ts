import {
  index,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "../accounts/users";
import { templates } from "./templates";

// Templates a user starred. Per user, so starring a built-in template doesn't star it for everyone.
export const templateStars = pgTable(
  "template_stars",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    templateId: uuid("template_id")
      .notNull()
      .references(() => templates.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.templateId] }),
    // The primary key starts with user_id, so template deletes need their own index
    index("idx_template_stars_template").on(t.templateId),
  ],
);
