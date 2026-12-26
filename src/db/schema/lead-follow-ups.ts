/**
 * lead_follow_ups — staff-scheduled reminders for a lead (Milestone 2,
 * spec Module Seven). "Overdue" / "Today" / "Upcoming" are derived by
 * comparing `due_at` against today (src/lib/booking/dashboard.ts todayIST())
 * and `is_completed` — there is no separate status enum. No automated
 * messages are ever sent off this table; it only reminds staff.
 */
import { boolean, date, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createdAt, updatedAt, uuidDefault } from "./_shared";
import { leads } from "./leads";
import { staff } from "./staff";

export const leadFollowUps = pgTable(
  "lead_follow_ups",
  {
    id: uuid("id").primaryKey().default(uuidDefault),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id),
    dueAt: date("due_at").notNull(),
    note: text("note"),
    /** Defaults to the lead's own assignedStaffId at creation time, but can
     *  diverge afterward (e.g. lead reassigned after the follow-up was set). */
    assignedStaffId: uuid("assigned_staff_id").references(() => staff.id),
    isCompleted: boolean("is_completed").notNull().default(false),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("lead_follow_ups_lead_id_idx").on(t.leadId),
    index("lead_follow_ups_due_at_idx").on(t.dueAt),
    index("lead_follow_ups_is_completed_idx").on(t.isCompleted),
  ],
);

export type LeadFollowUpRow = typeof leadFollowUps.$inferSelect;
export type NewLeadFollowUpRow = typeof leadFollowUps.$inferInsert;
