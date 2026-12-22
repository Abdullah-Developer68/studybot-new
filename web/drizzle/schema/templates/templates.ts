import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { templateCategoryEnum } from "../enums";
import { files } from "../chat/files";
import { users } from "../accounts/users";

export const templates = pgTable(
  "templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Null for built-in templates
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull(),
    description: text("description"),
    category: templateCategoryEnum("category").notNull(),
    sourceFileId: uuid("source_file_id").references(() => files.id, {
      onDelete: "set null",
    }),
    // DOCX copy used as the export shell (the upload itself when it is a DOCX)
    docxFileId: uuid("docx_file_id").references(() => files.id, {
      onDelete: "set null",
    }),
    body: jsonb("body").notNull(),
    pageSetup: jsonb("page_setup").notNull(),
    // How text placed in the uploaded file looks (TemplateLayout), for the editor
    layout: jsonb("layout"),
    // Legacy: stars now live per user in template_stars. Kept so other branches
    // sharing this database keep working; nothing on this branch reads it.
    starred: boolean("starred").notNull().default(false),
    usageCount: integer("usage_count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("idx_templates_user").on(t.userId),
    index("idx_templates_name_trgm").using("gin", sql`${t.name} gin_trgm_ops`),
  ],
);
