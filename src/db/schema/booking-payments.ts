/**
 * booking_payments — admin-entered payment receipts. Admin Bookings UI.
 *
 * Deliberately separate from `payments` (src/db/schema/payments.ts), which is
 * hard-locked to exactly ONE payment obligation per booking (DB-unique on
 * booking_id) for a future, gateway-based, pay-100%-up-front flow. This
 * project is a manual/offline booking aggregator: advances and balances are
 * collected over UPI/bank transfer/cash/etc. in multiple installments, so
 * each receipt an admin logs is its own row here. A booking's effective
 * payment status (UNPAID / PARTIALLY_PAID / PAID) is derived by summing
 * these rows against bookings.final_booking_amount_paise — never stored
 * redundantly.
 *
 * `payments` itself is untouched and remains reserved for the dormant
 * ./service.ts gateway-checkout flow.
 */
import { bigint, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createdAt, uuidDefault } from "./_shared";
import { bookings } from "./bookings";
import { bookingPaymentMethod } from "./enums";
import { users } from "./users";

export const bookingPayments = pgTable(
  "booking_payments",
  {
    id: uuid("id").primaryKey().default(uuidDefault),

    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id),

    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull(),
    method: bookingPaymentMethod("method").notNull(),

    /** UPI/bank transaction id, cheque number, etc. — free text. */
    referenceId: text("reference_id"),
    /** Internal only — never guest-facing. */
    notes: text("notes"),

    recordedByAdminId: text("recorded_by_admin_id").references(() => users.id),

    createdAt,
  },
  (t) => [
    index("booking_payments_booking_idx").on(t.bookingId),
    index("booking_payments_paid_at_idx").on(t.paidAt),
  ],
);

export type BookingPaymentRow = typeof bookingPayments.$inferSelect;
export type NewBookingPaymentRow = typeof bookingPayments.$inferInsert;
