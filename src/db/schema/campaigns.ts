/**
 * campaigns — the Broadcast Manager's campaign record (Milestone 4, spec
 * Module Nine). Covers both WhatsApp and Instagram — `channel` reuses the
 * existing communicationAccountKind enum (Milestone 1), and
 * `sendingAccountId` points at the same `communication_accounts` table
 * WhatsApp-number/Instagram-account management already uses; no separate
 * concept was needed for "select a WhatsApp number" here.
 *
 * `manualResponsesCount`/`manualBookingsCount`/`manualRevenuePaise` are
 * staff-entered after the fact — this app never has delivery/open/click
 * data to report (no official WhatsApp Cloud API send path exists), and
 * spec explicitly forbids fabricating those metrics.
 */
import { bigint, date, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createdAt, updatedAt, uuidDefault } from "./_shared";
import { campaignStatus, communicationAccountKind } from "./enums";
import { communicationAccounts } from "./communication-accounts";
import { staff } from "./staff";

export const campaigns = pgTable(
  "campaigns",
  {
    id: uuid("id").primaryKey().default(uuidDefault),
    name: text("name").notNull(),
    objective: text("objective"),
    channel: communicationAccountKind("channel").notNull(),
    sendingAccountId: uuid("sending_account_id").references(() => communicationAccounts.id),
    /** One of SEGMENT_DEFINITIONS' keys (src/lib/queries/segments.ts), or
     *  "custom" when customFilterJson is used instead. */
    audienceSegmentKey: text("audience_segment_key").notNull(),
    customFilterJson: jsonb("custom_filter_json"),
    message: text("message").notNull(),
    /** A reference/link, not an uploaded file — same convention as
     *  lead_activities.attachmentUrl (Milestone 2). */
    imageUrl: text("image_url"),
    ctaText: text("cta_text"),
    ctaUrl: text("cta_url"),
    /** Planning only — nothing is ever auto-sent on this date. */
    scheduledDate: date("scheduled_date"),
    internalNotes: text("internal_notes"),
    status: campaignStatus("status").notNull().default("DRAFT"),
    createdByStaffId: uuid("created_by_staff_id").references(() => staff.id),
    approvedByStaffId: uuid("approved_by_staff_id").references(() => staff.id),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    manualResponsesCount: integer("manual_responses_count"),
    manualBookingsCount: integer("manual_bookings_count"),
    manualRevenuePaise: bigint("manual_revenue_paise", { mode: "number" }),
    createdAt,
    updatedAt,
  },
  (t) => [index("campaigns_status_idx").on(t.status), index("campaigns_channel_idx").on(t.channel)],
);

export type CampaignRow = typeof campaigns.$inferSelect;
export type NewCampaignRow = typeof campaigns.$inferInsert;
