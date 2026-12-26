/**
 * lead_activities — append-only, unified timeline for a `leads` row.
 *
 * Milestone 1 wrote `created` / `status_changed` / `assigned` rows only.
 * Milestone 2 (Conversation Management) extends the same table — rather than
 * adding a second `lead_messages` table — with the conversation-entry columns
 * below, so a lead's "Notes & Activity" view is one ordered list instead of
 * something that needs merging two tables. `channel`/`communicationAccountId`/
 * `attachmentUrl` are only ever set on conversation-type rows (see
 * leadActivityType in ./enums); `staffId` is who logged the entry, never an
 * automated attribution. No row here ever claims real message delivery —
 * these are manually-logged records of what staff said/did (src/lib/queries/
 * service.ts addLeadTimelineEntry()), per the spec's manual-first rule.
 */
import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { uuidDefault } from "./_shared";
import { leadActivityType, leadChannel, leadStatus } from "./enums";
import { leads } from "./leads";
import { communicationAccounts } from "./communication-accounts";
import { staff } from "./staff";

export const leadActivities = pgTable(
  "lead_activities",
  {
    id: uuid("id").primaryKey().default(uuidDefault),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id),
    type: leadActivityType("type").notNull(),
    fromStatus: leadStatus("from_status"),
    toStatus: leadStatus("to_status"),
    note: text("note"),

    /** Milestone 2 — conversation-entry columns. Null on system-event rows
     *  (created/status_changed/assigned). */
    channel: leadChannel("channel"),
    communicationAccountId: uuid("communication_account_id").references(
      () => communicationAccounts.id,
    ),
    /** Who logged this entry — distinct from the lead's assignedStaffId. */
    staffId: uuid("staff_id").references(() => staff.id),
    /** A reference/link, not a real file upload — matches the spec's
     *  "attachment reference, if applicable". */
    attachmentUrl: text("attachment_url"),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("lead_activities_lead_id_idx").on(t.leadId),
    index("lead_activities_created_at_idx").on(t.createdAt),
    index("lead_activities_staff_id_idx").on(t.staffId),
  ],
);

export type LeadActivityRow = typeof leadActivities.$inferSelect;
export type NewLeadActivityRow = typeof leadActivities.$inferInsert;
