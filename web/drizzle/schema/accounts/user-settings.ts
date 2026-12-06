import { sql } from "drizzle-orm";
import { jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { themeEnum } from "../enums";
import { models } from "../chat/models";
import { templates } from "../templates/templates";
import { users } from "./users";

export const userSettings = pgTable("user_settings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  theme: themeEnum("theme").notNull().default("system"),
  defaultModelId: text("default_model_id").references(() => models.id, {
    onDelete: "set null",
  }),
  defaultTemplateId: uuid("default_template_id").references(
    () => templates.id,
    { onDelete: "set null" },
  ),
  notifications: jsonb("notifications")
    .notNull()
    .default(sql`'{}'::jsonb`),
  privacy: jsonb("privacy")
    .notNull()
    .default(sql`'{}'::jsonb`),
});
