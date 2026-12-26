/**
 * marketing_consent_events — append-only consent history (Milestone 4). The
 * spec explicitly asks for "consent history" as its own concept alongside
 * current consent state — this is that audit trail, same pattern as
 * lead_activities for leads.
 */
import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { uuidDefault } from "./_shared";
import { consentEventType } from "./enums";
import { marketingContacts } from "./marketing-contacts";

export const marketingConsentEvents = pgTable(
  "marketing_consent_events",
  {
    id: uuid("id").primaryKey().default(uuidDefault),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => marketingContacts.id),
    type: consentEventType("type").notNull(),
    source: text("source"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("marketing_consent_events_contact_id_idx").on(t.contactId)],
);

export type MarketingConsentEventRow = typeof marketingConsentEvents.$inferSelect;
export type NewMarketingConsentEventRow = typeof marketingConsentEvents.$inferInsert;
