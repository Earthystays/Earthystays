/**
 * marketing_contacts — the central marketing contact database (Milestone 4,
 * spec Module Eight). Keyed by `phoneNormalized`, the same dedup key leads
 * (Milestone 1) and the financial-foundation `users` table already use —
 * this is deliberate: it's what lets a contact be matched across every
 * WhatsApp number, Instagram, and the website without a fuzzy merge step.
 *
 * Consent is tracked SEPARATELY from the contact existing at all: a row here
 * can exist (created the moment someone enquires — see
 * src/lib/queries/contacts.ts upsertContactFromLead()) with isOptedIn still
 * false. Per spec: "A person making a booking enquiry does not automatically
 * give marketing consent." isOptedIn/consentSource/consentAt/optOutAt are
 * NEVER written directly — only through setContactConsent(), which also
 * appends a marketing_consent_events row (the audit trail).
 */
import { boolean, index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, updatedAt, uuidDefault } from "./_shared";
import { contactStatus, leadChannel } from "./enums";

export const marketingContacts = pgTable(
  "marketing_contacts",
  {
    id: uuid("id").primaryKey().default(uuidDefault),
    phoneNormalized: text("phone_normalized").notNull(),
    name: text("name"),
    email: text("email"),
    /** Where this contact was first seen — informational, never re-derived. */
    firstSeenSource: leadChannel("first_seen_source"),
    isOptedIn: boolean("is_opted_in").notNull().default(false),
    consentSource: text("consent_source"),
    consentAt: timestamp("consent_at", { withTimezone: true }),
    optOutAt: timestamp("opt_out_at", { withTimezone: true }),
    status: contactStatus("status").notNull().default("active"),
    createdAt,
    updatedAt,
  },
  (t) => [
    uniqueIndex("marketing_contacts_phone_normalized_uq").on(t.phoneNormalized),
    index("marketing_contacts_is_opted_in_idx").on(t.isOptedIn),
    index("marketing_contacts_status_idx").on(t.status),
  ],
);

export type MarketingContactRow = typeof marketingContacts.$inferSelect;
export type NewMarketingContactRow = typeof marketingContacts.$inferInsert;
