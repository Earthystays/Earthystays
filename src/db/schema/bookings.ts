/**
 * bookings — the real commercial booking (Phase 1B.5 Phase C).
 *
 * Separate from stored_inquiries (the lead record). Represents EITHER a property
 * stay OR an experience — enforced by a check constraint. The four state axes
 * are independent columns (booking / payment / payout / financial) — never a
 * single status.
 *
 * Snapshots (cancellation policy, commission, tax) are stored INLINE as
 * self-contained jsonb + queryable numeric columns. They are captured at
 * creation and MUST NOT change if the property's live policy/rules change
 * later. The CommissionRule / TaxRule tables arrive in Phase E; the nullable
 * `*_rule_id` columns are reserved for linking to them without altering the
 * immutable snapshot data.
 *
 * PK is an internal uuid. The human-readable `booking_number`
 * (ES-YYYYMMDD-NNNNNN) is a separate UNIQUE column, never the PK.
 *
 * NO financial capture happens here — money movement is later phases.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, updatedAt, uuidDefault } from "./_shared";
import {
  actorKind,
  bookingKind,
  bookingSource,
  bookingStatus,
  cancellationPolicy,
  financialStatus,
  payoutStatus,
  paymentStatus,
  pricingEntryMode,
} from "./enums";
import { experiences } from "./experiences";
import { properties } from "./properties";
import { storedInquiries } from "./stored-inquiries";
import { users } from "./users";

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().default(uuidDefault),
    /** Human ref ES-YYYYMMDD-NNNNNN. Unique, but NOT the primary key. */
    bookingNumber: text("booking_number").notNull(),

    /** Optional link to the originating lead. Legacy leads are never auto-linked. */
    inquiryId: text("inquiry_id").references(() => storedInquiries.id),

    kind: bookingKind("kind").notNull(),

    guestId: text("guest_id")
      .notNull()
      .references(() => users.id),
    /** Denormalized at creation — the payout host (may be the internal entity). */
    hostId: text("host_id")
      .notNull()
      .references(() => users.id),

    propertyId: text("property_id").references(() => properties.slug),
    experienceId: text("experience_id").references(() => experiences.slug),

    /** Property stays. */
    checkIn: date("check_in"),
    checkOut: date("check_out"),
    /** Experience bookings. */
    experienceDate: timestamp("experience_date", { withTimezone: true }),

    guestsCount: integer("guests_count").notNull().default(1),
    /** Admin Bookings UI — the adults/children split behind guestsCount
     *  (guestsCount = adultsCount + childrenCount for property bookings).
     *  Nullable: rows created before this column existed have no split on
     *  record; the detail page falls back to treating guestsCount as all
     *  adults for those. */
    adultsCount: integer("adults_count"),
    childrenCount: integer("children_count"),
    unitsCount: integer("units_count").notNull().default(1),

    currency: char("currency", { length: 3 }).notNull().default("INR"),

    /**
     * Money in integer paise, GST-exclusive Guest Price and full Guest Total.
     * Renamed from original_price_paise / expected_guest_total_paise (Phase 1)
     * to match the approved UI terminology — no production data existed under
     * the old names.
     */
    guestPricePaise: bigint("guest_price_paise", { mode: "number" }).notNull(),
    guestTotalPaise: bigint("guest_total_paise", {
      mode: "number",
    }).notNull(),

    /* ── Phase 1 pricing — Host Net Rate + Earthy Markup, NOT commission ── */
    /** Which of the two Phase 1 pricing paths produced guest_price_paise. */
    pricingEntryMode: pricingEntryMode("pricing_entry_mode").notNull().default("host_net_plus_markup"),
    /** Partner/Other Host only — the actual rate agreed with the host for
     *  THIS stay (never derived from a generic property base price). Null
     *  for direct_price (Earthy-managed) bookings. */
    hostNetRatePaise: bigint("host_net_rate_paise", { mode: "number" }),
    /** Partner/Other Host only — the actual markup agreed for THIS booking.
     *  Null for direct_price bookings. guest_price_paise = the two summed. */
    earthyMarkupPaise: bigint("earthy_markup_paise", { mode: "number" }),

    /* ── Four independent state axes ─────────────────────────────────── */
    bookingStatus: bookingStatus("booking_status").notNull().default("PENDING_PAYMENT"),
    paymentStatus: paymentStatus("payment_status").notNull().default("UNPAID"),
    payoutStatus: payoutStatus("payout_status").notNull().default("NOT_ELIGIBLE"),
    financialStatus: financialStatus("financial_status").notNull().default("OPEN"),

    /* ── Immutable snapshots (captured at creation) ──────────────────── */
    /** Structured cancellation policy: type, tiers, thresholds, version, ts. */
    cancellationPolicyType: cancellationPolicy("cancellation_policy_type"),
    cancellationPolicySnapshot: jsonb("cancellation_policy_snapshot").notNull(),

    /**
     * Reserved for a possible future 'commission' pricing mode. NEVER
     * populated by Phase 1 code — Phase 1 uses Host Net Rate + Earthy Markup
     * (or direct Guest Price for Earthy-managed properties), never commission.
     * Relaxed to nullable (was not-null) for exactly that reason.
     */
    commissionBps: integer("commission_bps"),
    commissionRuleId: uuid("commission_rule_id"), // reserved for Phase E linkage
    commissionSnapshot: jsonb("commission_snapshot"),

    gstRateBps: integer("gst_rate_bps").notNull(),
    taxRuleId: uuid("tax_rule_id"), // reserved for Phase E linkage
    taxSnapshot: jsonb("tax_snapshot").notNull(),

    /* ── Lifecycle timestamps ────────────────────────────────────────── */
    /** Payment/hold deadline — mirrors the active inventory hold's expiresAt. */
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    checkedOutAt: timestamp("checked_out_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: actorKind("cancelled_by"),
    expiredAt: timestamp("expired_at", { withTimezone: true }),

    /** true once the booking targets Earthy-owned inventory (internal host). */
    isInternalInventory: boolean("is_internal_inventory").notNull().default(false),

    /** Phase 1 minimal audit: which admin created this booking. Null for any
     *  future guest-self-service booking path (out of Phase 1 scope). */
    createdByAdminId: text("created_by_admin_id").references(() => users.id),

    /* ── Admin Bookings UI (manual/offline aggregator flow) ────────────
     * A separate, flat pricing model from the Host-Net-Rate/Markup/GST
     * fields above: Final Booking Amount = Accommodation (guest_price_paise)
     * − Discount + Additional Charges. No tax is shown or applied here
     * (gst_rate_bps/tax_snapshot above are still populated, at 0%, purely to
     * satisfy their NOT NULL constraints). Security deposit is tracked
     * separately and is never counted as accommodation revenue. Actual
     * payments received live in booking_payments, not here or in `payments`.
     */
    discountPaise: bigint("discount_paise", { mode: "number" }).notNull().default(0),
    additionalChargesPaise: bigint("additional_charges_paise", { mode: "number" }).notNull().default(0),
    securityDepositPaise: bigint("security_deposit_paise", { mode: "number" }).notNull().default(0),
    /** Nullable (not every booking-creation path populates it, e.g. the
     *  dormant ./service.ts gateway flow) — always set by createAdminBooking. */
    finalBookingAmountPaise: bigint("final_booking_amount_paise", { mode: "number" }),
    /** Admin Bookings UI per-night pricing (added after Phase 1 launch) —
     *  guest_price_paise/accommodation amount = this × nights. Nullable:
     *  bookings created before this existed only ever stored the lump-sum
     *  total, never a nightly rate, so there's nothing to backfill. GST (if
     *  any) lives in gst_rate_bps/tax_snapshot above, reused rather than
     *  duplicated — see src/lib/booking/admin-pricing.ts. */
    pricePerNightPaise: bigint("price_per_night_paise", { mode: "number" }),

    /** One PDF invoice per booking, generated once (on → CONFIRMED) and
     *  reused on every resend — never regenerated per send. Nullable: unset
     *  until generation; also permanently null for bookings that predate
     *  this feature (no retroactive backfill). See src/lib/invoice/. */
    invoiceNumber: text("invoice_number"),
    invoicePdfUrl: text("invoice_pdf_url"),
    invoiceGeneratedAt: timestamp("invoice_generated_at", { withTimezone: true }),

    /** Set the first time a confirmation email goes out for this booking —
     *  either automatically (on → CONFIRMED) or via the admin's manual
     *  "Email confirmation" button, whichever happens first. The automatic
     *  send checks this and skips if already set, so a booking never gets
     *  auto-emailed twice (e.g. CONFIRMED → CHECKED_IN → CONFIRMED again);
     *  the manual button ignores it and always resends on request, updating
     *  it to the latest send time. */
    confirmationEmailSentAt: timestamp("confirmation_email_sent_at", { withTimezone: true }),

    /** Same one-time-send guard as confirmationEmailSentAt, for the
     *  WhatsApp confirmation (sent only when the guest has opted in and the
     *  Cloud API is configured — see sendBookingConfirmationWhatsApp). */
    confirmationWhatsappSentAt: timestamp("confirmation_whatsapp_sent_at", { withTimezone: true }),
    confirmationWhatsappLastError: text("confirmation_whatsapp_last_error"),

    bookingSource: bookingSource("booking_source"),
    /** Staff-only: never exposed on any guest-facing route. */
    internalNotes: text("internal_notes"),

    createdAt,
    updatedAt,
  },
  (t) => [
    uniqueIndex("bookings_number_uq").on(t.bookingNumber),
    // Postgres unique indexes treat NULL as distinct from every other NULL,
    // so this allows unlimited not-yet-invoiced bookings alongside it.
    uniqueIndex("bookings_invoice_number_uq").on(t.invoiceNumber),
    index("bookings_guest_idx").on(t.guestId),
    index("bookings_host_idx").on(t.hostId),
    index("bookings_property_idx").on(t.propertyId),
    index("bookings_experience_idx").on(t.experienceId),
    index("bookings_booking_status_idx").on(t.bookingStatus),
    index("bookings_payment_status_idx").on(t.paymentStatus),
    index("bookings_check_in_idx").on(t.checkIn),
    // Exactly one of property / experience, matching `kind`.
    check(
      "bookings_one_target_ck",
      sql`(
        (${t.kind} = 'property' AND ${t.propertyId} IS NOT NULL AND ${t.experienceId} IS NULL)
        OR
        (${t.kind} = 'experience' AND ${t.experienceId} IS NOT NULL AND ${t.propertyId} IS NULL)
      )`,
    ),
    // Property stays need a date range; experiences need a datetime.
    check(
      "bookings_dates_ck",
      sql`(
        (${t.kind} = 'property' AND ${t.checkIn} IS NOT NULL AND ${t.checkOut} IS NOT NULL AND ${t.checkOut} > ${t.checkIn})
        OR
        (${t.kind} = 'experience' AND ${t.experienceDate} IS NOT NULL)
      )`,
    ),
    // INR-only for V1.
    check("bookings_inr_only_ck", sql`${t.currency} = 'INR'`),
  ],
);

export type BookingRow = typeof bookings.$inferSelect;
export type NewBookingRow = typeof bookings.$inferInsert;
