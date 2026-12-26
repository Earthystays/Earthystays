/**
 * staff — lightweight team-member list for the Query & Marketing Management
 * System (Milestone 1). Deliberately NOT an auth identity: admin login stays
 * the single shared ADMIN_PASSWORD session (see src/lib/admin-auth.ts). This
 * table exists only so a lead/communication account can be "assigned to"
 * someone by name in the UI — no session, no password, no permissions.
 */
import { boolean, index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, updatedAt, uuidDefault } from "./_shared";

export const staff = pgTable(
  "staff",
  {
    id: uuid("id").primaryKey().default(uuidDefault),
    name: text("name").notNull(),
    email: text("email"),
    isActive: boolean("is_active").notNull().default(true),
    /** At most one staff row has this true — enforced in the service layer
     *  (setDefaultWebsiteLeadStaff), not a DB constraint. Milestone 5's
     *  spec asks for "a default staff member" (singular), not round-robin. */
    isDefaultForWebsiteLeads: boolean("is_default_for_website_leads").notNull().default(false),
    createdAt,
    updatedAt,
  },
  (t) => [index("staff_is_active_idx").on(t.isActive)],
);

export type StaffRow = typeof staff.$inferSelect;
export type NewStaffRow = typeof staff.$inferInsert;
