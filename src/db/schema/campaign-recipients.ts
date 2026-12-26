/**
 * campaign_recipients — a frozen snapshot of who a campaign was prepared
 * for, taken once (src/lib/queries/campaigns.ts finalizeCampaignRecipients())
 * when staff finalize it for sending — never recomputed afterward, so the
 * exported list and later reporting stay stable even if contacts change or
 * opt out later. `phoneNormalized`/`name` are denormalized so the snapshot
 * survives even if the contact row is later deleted.
 */
import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { uuidDefault } from "./_shared";
import { campaigns } from "./campaigns";
import { marketingContacts } from "./marketing-contacts";

export const campaignRecipients = pgTable(
  "campaign_recipients",
  {
    id: uuid("id").primaryKey().default(uuidDefault),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    contactId: uuid("contact_id").references(() => marketingContacts.id),
    phoneNormalized: text("phone_normalized").notNull(),
    name: text("name"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("campaign_recipients_campaign_id_idx").on(t.campaignId)],
);

export type CampaignRecipientRow = typeof campaignRecipients.$inferSelect;
export type NewCampaignRecipientRow = typeof campaignRecipients.$inferInsert;
