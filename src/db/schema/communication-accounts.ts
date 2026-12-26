/**
 * communication_accounts — the WhatsApp/Instagram numbers or handles Earthy
 * Stays uses to receive enquiries (Milestone 1, spec Module Two).
 *
 * Enquiries are entered manually against one of these accounts — there is no
 * live WhatsApp/Instagram sync in V1 (no Cloud API inbox, no browser
 * automation). This table exists purely so every lead can record and filter
 * by *which* number/handle it came in on, and so a responsible staff member
 * can be attached to each account.
 */
import { index, pgTable, text, uuid, boolean } from "drizzle-orm/pg-core";
import { createdAt, updatedAt, uuidDefault } from "./_shared";
import { communicationAccountKind } from "./enums";
import { staff } from "./staff";

export const communicationAccounts = pgTable(
  "communication_accounts",
  {
    id: uuid("id").primaryKey().default(uuidDefault),
    /** e.g. "WhatsApp 1 – Main Reservations". Editable display name. */
    name: text("name").notNull(),
    kind: communicationAccountKind("kind").notNull(),
    /** Phone number (WhatsApp) or @handle (Instagram). Display only. */
    displayIdentifier: text("display_identifier"),
    isActive: boolean("is_active").notNull().default(true),
    responsibleStaffId: uuid("responsible_staff_id").references(() => staff.id),
    notes: text("notes"),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("communication_accounts_kind_idx").on(t.kind),
    index("communication_accounts_is_active_idx").on(t.isActive),
  ],
);

export type CommunicationAccountRow = typeof communicationAccounts.$inferSelect;
export type NewCommunicationAccountRow = typeof communicationAccounts.$inferInsert;
