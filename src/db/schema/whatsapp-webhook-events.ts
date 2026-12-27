/**
 * whatsapp_webhook_events — append-only log of inbound WhatsApp Cloud API
 * webhook deliveries (WhatsApp Integration pilot).
 *
 * `metaMessageId` is Meta's own message id and the idempotency key — Meta
 * retries webhook deliveries on anything but a fast 2xx, so the same message
 * can arrive more than once. `rawPayload` is kept for audit/debugging only,
 * same convention as other append-only audit tables in this codebase
 * (lead_activities, marketing_consent_events) — never the source of truth
 * for current state, just a record of what happened and when.
 */
import { index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { uuidDefault } from "./_shared";
import { communicationAccounts } from "./communication-accounts";

export const whatsappWebhookEvents = pgTable(
  "whatsapp_webhook_events",
  {
    id: uuid("id").primaryKey().default(uuidDefault),
    metaMessageId: text("meta_message_id").notNull(),
    communicationAccountId: uuid("communication_account_id").references(() => communicationAccounts.id),
    fromPhone: text("from_phone").notNull(),
    rawPayload: jsonb("raw_payload").notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("whatsapp_webhook_events_meta_message_id_uq").on(t.metaMessageId),
    index("whatsapp_webhook_events_communication_account_idx").on(t.communicationAccountId),
  ],
);

export type WhatsappWebhookEventRow = typeof whatsappWebhookEvents.$inferSelect;
export type NewWhatsappWebhookEventRow = typeof whatsappWebhookEvents.$inferInsert;
