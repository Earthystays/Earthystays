/**
 * saved_replies — the reusable quick-reply library (Milestone 3, spec Module
 * Six). `body` carries literal `{guest_name}`/`{check_in}`/`{check_out}`/
 * `{property_name}`/`{price}`/`{number_of_guests}` placeholders, substituted
 * at insert-time by src/lib/queries/quick-replies.ts renderReplyTemplate() —
 * never partially/silently, a missing var is left as the literal placeholder
 * so staff notice it before sending.
 */
import { index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, updatedAt, uuidDefault } from "./_shared";
import { quickReplyCategory } from "./enums";

export const savedReplies = pgTable(
  "saved_replies",
  {
    id: uuid("id").primaryKey().default(uuidDefault),
    category: quickReplyCategory("category").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    createdAt,
    updatedAt,
  },
  (t) => [index("saved_replies_category_idx").on(t.category)],
);

export type SavedReplyRow = typeof savedReplies.$inferSelect;
export type NewSavedReplyRow = typeof savedReplies.$inferInsert;
