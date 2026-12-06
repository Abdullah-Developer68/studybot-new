import {
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { models } from "../chat/models";
import { users } from "./users";

// Models a user pinned as favourites in the model picker
export const userFavouriteModels = pgTable(
  "user_favourite_models",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    modelId: text("model_id")
      .notNull()
      .references(() => models.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.modelId] }),
    // The primary key starts with user_id, so model deletes need their own index
    index("idx_user_favourite_models_model").on(t.modelId),
  ],
);
