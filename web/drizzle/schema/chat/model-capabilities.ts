import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { models } from "./models";

// Capability tags per model, for example vision or web_search
export const modelCapabilities = pgTable(
  "model_capabilities",
  {
    modelId: text("model_id")
      .notNull()
      .references(() => models.id, { onDelete: "cascade" }),
    capability: text("capability").notNull(),
  },
  (t) => [primaryKey({ columns: [t.modelId, t.capability] })],
);
