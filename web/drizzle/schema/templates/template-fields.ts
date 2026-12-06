import {
  boolean,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { fieldSourceEnum } from "../enums";
import { templates } from "./templates";

export const templateFields = pgTable(
  "template_fields",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templateId: uuid("template_id")
      .notNull()
      .references(() => templates.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    label: text("label").notNull(),
    fillFrom: fieldSourceEnum("fill_from").notNull(),
    required: boolean("required").notNull().default(false),
    position: smallint("position").notNull(),
  },
  (t) => [
    uniqueIndex("uq_template_fields_template_key").on(t.templateId, t.key),
  ],
);
