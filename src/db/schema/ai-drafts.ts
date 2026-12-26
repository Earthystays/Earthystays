/**
 * ai_drafts — the AI Reply Assistant's draft-management record (Milestone 3,
 * spec Module Five). No Claude API is ever called from this app: `promptText`
 * is a structured block staff copy into Claude themselves; `draftText` is
 * what they paste back. `editedText` is kept SEPARATE from `draftText` (per
 * spec: "maintain the original draft and any edited version for audit
 * purposes") — approving/sending never overwrites the original. A draft can
 * only be used once it has passed through `APPROVED` — mandatory human
 * review, never auto-sent.
 */
import { index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, updatedAt, uuidDefault } from "./_shared";
import { aiDraftStatus, aiPromptTemplate } from "./enums";
import { leads } from "./leads";
import { staff } from "./staff";

export const aiDrafts = pgTable(
  "ai_drafts",
  {
    id: uuid("id").primaryKey().default(uuidDefault),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id),
    template: aiPromptTemplate("template").notNull(),
    /** The generated prompt block copied to Claude — kept for audit. */
    promptText: text("prompt_text").notNull(),
    /** What staff pasted back from Claude, verbatim. */
    draftText: text("draft_text"),
    /** Staff's edited version, if any — draftText above is never mutated. */
    editedText: text("edited_text"),
    status: aiDraftStatus("status").notNull().default("DRAFT"),
    createdByStaffId: uuid("created_by_staff_id").references(() => staff.id),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("ai_drafts_lead_id_idx").on(t.leadId),
    index("ai_drafts_status_idx").on(t.status),
  ],
);

export type AiDraftRow = typeof aiDrafts.$inferSelect;
export type NewAiDraftRow = typeof aiDrafts.$inferInsert;
