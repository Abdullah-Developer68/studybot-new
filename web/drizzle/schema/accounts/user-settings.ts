import { sql } from "drizzle-orm";
import { boolean, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { themeEnum } from "../enums";
import { models } from "../chat/models";
import { templates } from "../templates/templates";
import { users } from "./users";

export const userSettings = pgTable("user_settings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  theme: themeEnum("theme").notNull().default("system"),
  compactSidebar: boolean("compact_sidebar").notNull().default(false),
  defaultModelId: text("default_model_id").references(() => models.id, {
    onDelete: "set null",
  }),
  defaultTemplateId: uuid("default_template_id").references(
    () => templates.id,
    { onDelete: "set null" },
  ),
  humanizerDefaults: jsonb("humanizer_defaults")
    .notNull()
    .default(
      sql`'{"tone":"university","strength":"balanced","keepCitations":true}'::jsonb`,
    ),
  exportDefaults: jsonb("export_defaults")
    .notNull()
    .default(sql`'{"defaultFormat":"docx","includePageNumbers":true}'::jsonb`),
  notifications: jsonb("notifications")
    .notNull()
    .default(
      sql`'{"scanComplete":true,"creditAlerts":true,"productUpdates":false}'::jsonb`,
    ),
  privacy: jsonb("privacy")
    .notNull()
    .default(
      sql`'{"zeroDataRetention":true,"noTraining":true,"saveHistory":true}'::jsonb`,
    ),
});
