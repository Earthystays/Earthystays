/**
 * leads — the enquiry record for the new Query & Marketing Management System
 * (Milestone 1).
 *
 * This is a DELIBERATE THIRD enquiry store alongside the legacy JSON
 * `data/inquiries.json` (still live behind /admin/inquiries) and the
 * one-time-migrated `stored_inquiries` Postgres snapshot of that file. Per
 * the Milestone 0 audit, `leads` is the canonical store GOING FORWARD for
 * this new system; reconciling/retiring the other two is an explicit later
 * decision, not done here. The public website enquiry form
 * (src/app/api/inquiries/route.ts) is NOT wired to this table yet — that is
 * Milestone 5 (Website Integration) — so this table is populated only by
 * manual entry (website/WhatsApp/Instagram/phone leads logged by staff)
 * until then.
 *
 * No FK to `users` (Postgres or the JSON guest store) — same precedent as
 * `stored_inquiries`, which also stands alone. The audit found the app has
 * two separate, unreconciled guest-identity stores; this table avoids
 * entangling with either. Guest matching here is purely by `phone_normalized`
 * (see src/lib/booking/guest-matching.ts normalizePhone(), reused as-is).
 *
 * `lead_number` follows the exact pattern of `bookings.booking_number`
 * (see src/lib/booking/booking-number.ts) but with a LEAD- prefix and its
 * own sequence (`lead_number_seq`, added by hand to the generated migration —
 * see drizzle/0002_phase_c_booking_holds.sql for the precedent).
 */
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, updatedAt, uuidDefault } from "./_shared";
import { leadChannel, leadStatus, propertyType } from "./enums";
import { bookings } from "./bookings";
import { communicationAccounts } from "./communication-accounts";
import { staff } from "./staff";

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().default(uuidDefault),
    /** LEAD-YYYYMMDD-NNNNNN — unique, never the PK. */
    leadNumber: text("lead_number").notNull(),

    guestName: text("guest_name").notNull(),
    phone: text("phone").notNull(),
    /** Digits-only, country-code-normalized — see normalizePhone(). Null
     *  when the phone didn't parse; never guessed at. */
    phoneNormalized: text("phone_normalized"),
    email: text("email"),

    channel: leadChannel("channel").notNull(),
    /** Set only when channel = 'whatsapp' or 'instagram'. */
    communicationAccountId: uuid("communication_account_id").references(
      () => communicationAccounts.id,
    ),

    checkIn: date("check_in"),
    checkOut: date("check_out"),
    adultsCount: integer("adults_count"),
    childrenCount: integer("children_count"),
    budgetPerNightPaise: bigint("budget_per_night_paise", { mode: "number" }),
    preferredLocation: text("preferred_location"),
    /** Reuses the existing villa/apartment/hotel/hostel enum — not a new
     *  vocabulary. Nullable: a lead may not specify one. */
    propertyType: propertyType("property_type"),
    bedrooms: integer("bedrooms"),
    privatePoolRequired: boolean("private_pool_required").notNull().default(false),
    petFriendly: boolean("pet_friendly").notNull().default(false),
    specialRequirements: text("special_requirements"),

    status: leadStatus("status").notNull().default("NEW"),
    assignedStaffId: uuid("assigned_staff_id").references(() => staff.id),
    internalNotes: text("internal_notes"),

    /** Set later, when this lead converts into a real Booking. Never set at
     *  creation — mirrors stored_inquiries.booking_id. */
    bookingId: uuid("booking_id").references(() => bookings.id),

    /** Bumped on every status change / assignment / note (see
     *  src/lib/queries/service.ts) — drives the "Last activity" column and
     *  default sort without a join against lead_activities. */
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true })
      .notNull()
      .defaultNow(),

    createdAt,
    updatedAt,
  },
  (t) => [
    uniqueIndex("leads_lead_number_uq").on(t.leadNumber),
    index("leads_phone_normalized_idx").on(t.phoneNormalized),
    index("leads_status_idx").on(t.status),
    index("leads_assigned_staff_idx").on(t.assignedStaffId),
    index("leads_channel_idx").on(t.channel),
    index("leads_communication_account_idx").on(t.communicationAccountId),
    index("leads_check_in_idx").on(t.checkIn),
    index("leads_created_at_idx").on(t.createdAt),
  ],
);

export type LeadRow = typeof leads.$inferSelect;
export type NewLeadRow = typeof leads.$inferInsert;
