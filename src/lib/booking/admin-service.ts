/**
 * Admin booking service — Phase 1.
 *
 * Separate from ./service.ts on purpose: ./service.ts is the pre-existing,
 * gateway-oriented, guest-checkout flow (15-minute hold, webhook-verified
 * confirmation, commission-based pricing) — untouched by Phase 1 and left
 * dormant for a future online-payment phase. This module is the new,
 * parallel path for ADMIN-created bookings: a configurable (default 72h)
 * hold, manual payment confirmation, and Host Net Rate + Earthy Markup (or
 * direct Guest Price) pricing — never commission.
 *
 *   createAdminBooking()      → property eligibility + date availability +
 *                                guest find-or-create + pricing snapshot,
 *                                then (one txn) booking (PENDING_PAYMENT) +
 *                                active inventory_hold + UNPAID payment.
 *   confirmPaymentManually()  → (one txn, atomically) payment→PAID,
 *                                booking→CONFIRMED, hold→converted. No code
 *                                path can leave these three inconsistent.
 *   cancelBooking()           → (one txn) booking→CANCELLED, hold→released.
 *                                Dates become available immediately.
 *   extendHold()               → (one txn) hold.expires_at updated + a
 *                                hold_extensions audit row written.
 *   expireStaleHolds()         → re-exported from ./service.ts — the same
 *                                generic lazy-expiry cleanup already built
 *                                for the gateway path works unchanged here,
 *                                since it doesn't care which flow created a
 *                                hold or booking.
 *
 * NO gateway, NO webhook, NO ledger, NO payout, NO refund logic here.
 */
import { and, eq, sql } from "drizzle-orm";
import type { Database } from "../../db/client";
import * as schema from "../../db/schema";
import { INTERNAL_EARTHY_USER_ID } from "../../db/internal-entity";
import { buildCancellationSnapshot } from "../finance/cancellation-policies";
import { FINANCE_DEFAULTS } from "../finance/config";
import { type AuditSink, consoleAuditSink } from "./audit";
import { formatBookingNumber } from "./booking-number";
import { BookingError } from "./errors";
import { isDateRangeAvailable, isLiveOnWebsite } from "./eligibility";
import { findOrCreateGuest } from "./guest-matching";
import { defaultHoldExpiresAt } from "./hold-config";
import { nightsBetween } from "./overlap";
import { computeBookingPricing, type PricingInput } from "./pricing";

export { expireHolds as expireStaleHolds } from "./service";

/** Postgres exclusion-violation SQLSTATE — same guard as ./service.ts. */
const EXCLUSION_VIOLATION = "23P01";

export type AdminBookingDeps = {
  db: Database;
  audit?: AuditSink;
  now?: () => Date;
};

export type CreateAdminBookingInput = {
  propertySlug: string;
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  guestsCount: number;
  guest: { fullName: string; phone: string; email: string };
  pricing: PricingInput;
  createdByAdminId: string;
  /** Overrides the 72h default (see hold-config.ts). */
  holdExpiresAt?: Date;
  inquiryId?: string | null;
};

export type CreateAdminBookingResult = {
  bookingId: string;
  bookingNumber: string;
  holdId: string;
  paymentId: string;
  guestId: string;
  guestPricePaise: number;
  guestTotalPaise: number;
  holdExpiresAt: Date;
};

export async function createAdminBooking(
  deps: AdminBookingDeps,
  input: CreateAdminBookingInput,
): Promise<CreateAdminBookingResult> {
  const now = deps.now?.() ?? new Date();
  const audit = deps.audit ?? consoleAuditSink;
  const { db } = deps;

  if (!Number.isInteger(input.guestsCount) || input.guestsCount < 1) {
    throw new BookingError("INVALID_GUEST_COUNT", "guestsCount must be >= 1");
  }

  // ── Eligibility: LIVE ON WEBSITE + BOOKABLE (dates checked separately next) ──
  const property = await db.query.properties.findFirst({ where: eq(schema.properties.slug, input.propertySlug) });
  if (!property) throw new BookingError("PROPERTY_NOT_FOUND", input.propertySlug);
  if (!property.isBookable || !isLiveOnWebsite(property.slug)) {
    throw new BookingError("PROPERTY_NOT_ELIGIBLE", `${property.slug} is not Live+Bookable`);
  }

  // ── Requested dates available (legacy blocked-dates.json ∪ inventory_holds) ──
  let nights: number;
  try {
    nights = nightsBetween(input.checkIn, input.checkOut);
  } catch (err) {
    throw new BookingError("INVALID_DATES", err instanceof Error ? err.message : String(err));
  }
  if (nights < 1) throw new BookingError("INVALID_DATES", "at least one night required");
  const availability = await isDateRangeAvailable(db, property.slug, input.checkIn, input.checkOut, now);
  if (!availability.available) {
    throw new BookingError(
      "INVENTORY_UNAVAILABLE",
      `${property.slug} is not available for ${input.checkIn}–${input.checkOut} (conflicts: ${availability.conflictingDates.join(", ")})`,
    );
  }

  // ── Pricing: Host Net Rate + Earthy Markup, or direct Guest Price. No commission. ──
  const pricing = computeBookingPricing(input.pricing, nights, now);

  const holdExpiresAt = input.holdExpiresAt ?? defaultHoldExpiresAt(now);
  const isInternalInventory = property.hostId == null;
  const hostId = property.hostId ?? (await internalEarthyUserId(db));

  const policyType = property.cancellationPolicy ?? FINANCE_DEFAULTS.propertyCancellationPolicy;

  try {
    return await db.transaction(async (tx) => {
      const { id: guestId } = await findOrCreateGuest(tx, input.guest);

      const [{ seq }] = (await tx.execute(
        sql`select nextval('booking_number_seq') as seq`,
      )) as unknown as Array<{ seq: number }>;
      const bookingNumber = formatBookingNumber(Number(seq), now);

      const [booking] = await tx
        .insert(schema.bookings)
        .values({
          bookingNumber,
          inquiryId: input.inquiryId ?? null,
          kind: "property",
          guestId,
          hostId,
          propertyId: property.slug,
          checkIn: input.checkIn,
          checkOut: input.checkOut,
          guestsCount: input.guestsCount,
          unitsCount: 1,
          currency: "INR",
          guestPricePaise: pricing.guestPricePaise,
          guestTotalPaise: pricing.guestTotalPaise,
          pricingEntryMode: pricing.pricingEntryMode,
          hostNetRatePaise: pricing.hostNetRatePaise,
          earthyMarkupPaise: pricing.earthyMarkupPaise,
          // commissionBps / commissionSnapshot intentionally left null — Phase 1
          // never uses a commission model.
          bookingStatus: "PENDING_PAYMENT",
          paymentStatus: "UNPAID",
          payoutStatus: "NOT_ELIGIBLE",
          financialStatus: "OPEN",
          cancellationPolicyType: policyType,
          cancellationPolicySnapshot: buildCancellationSnapshot(policyType, now),
          gstRateBps: pricing.gstRateBps,
          taxSnapshot: pricing.taxSnapshot,
          isInternalInventory,
          createdByAdminId: input.createdByAdminId,
          holdExpiresAt,
        })
        .returning({ id: schema.bookings.id });

      const [hold] = await tx
        .insert(schema.inventoryHolds)
        .values({
          bookingId: booking.id,
          inventoryType: "property",
          inventoryId: property.slug,
          startDate: new Date(`${input.checkIn}T00:00:00.000Z`),
          endDate: new Date(`${input.checkOut}T00:00:00.000Z`),
          unitsCount: 1,
          expiresAt: holdExpiresAt,
          status: "active",
        })
        .returning({ id: schema.inventoryHolds.id });

      const [payment] = await tx
        .insert(schema.payments)
        .values({
          bookingId: booking.id,
          kind: "full",
          amountPaise: pricing.guestTotalPaise,
          currency: "INR",
          status: "UNPAID",
          idempotencyKey: `admin-${booking.id}`,
        })
        .returning({ id: schema.payments.id });

      await audit.emit({ action: "booking.created", entity: "booking", entityId: booking.id, actorKind: "admin", actorId: input.createdByAdminId, at: now.toISOString(), metadata: { bookingNumber, source: "admin" } });
      await audit.emit({ action: "hold.created", entity: "inventory_hold", entityId: hold.id, actorKind: "admin", actorId: input.createdByAdminId, at: now.toISOString(), metadata: { expiresAt: holdExpiresAt.toISOString() } });
      await audit.emit({ action: "payment.created", entity: "payment", entityId: payment.id, actorKind: "system", at: now.toISOString(), metadata: { amountPaise: pricing.guestTotalPaise } });

      return {
        bookingId: booking.id,
        bookingNumber,
        holdId: hold.id,
        paymentId: payment.id,
        guestId,
        guestPricePaise: pricing.guestPricePaise,
        guestTotalPaise: pricing.guestTotalPaise,
        holdExpiresAt,
      };
    });
  } catch (err: unknown) {
    if (isExclusionViolation(err)) {
      throw new BookingError("INVENTORY_UNAVAILABLE", "those dates were just taken by another booking");
    }
    throw err;
  }
}

/**
 * Manual payment confirmation (Phase 1 — no gateway). Atomically:
 * payment → PAID, booking → CONFIRMED, hold → converted. A booking can never
 * end up paid-but-pending, or confirmed-without-a-permanent-hold — every
 * branch of this function either commits all three changes or none of them.
 */
export async function confirmPaymentManually(
  deps: AdminBookingDeps,
  input: { bookingId: string; confirmedByAdminId: string },
): Promise<{ bookingId: string; paymentId: string; holdId: string | null }> {
  const now = deps.now?.() ?? new Date();
  const audit = deps.audit ?? consoleAuditSink;

  return deps.db.transaction(async (tx) => {
    const booking = await tx.query.bookings.findFirst({ where: eq(schema.bookings.id, input.bookingId) });
    if (!booking) throw new BookingError("BOOKING_NOT_PENDING", input.bookingId);
    if (booking.bookingStatus !== "PENDING_PAYMENT") {
      throw new BookingError("BOOKING_NOT_PENDING", `booking is ${booking.bookingStatus}, not PENDING_PAYMENT`);
    }

    const payment = await tx.query.payments.findFirst({ where: eq(schema.payments.bookingId, booking.id) });
    if (!payment) throw new BookingError("PAYMENT_NOT_VERIFIED", "no payment obligation on this booking");

    await tx
      .update(schema.payments)
      .set({ status: "PAID", paidAt: now, updatedAt: now })
      .where(eq(schema.payments.id, payment.id));

    await tx
      .update(schema.bookings)
      .set({ bookingStatus: "CONFIRMED", paymentStatus: "PAID", confirmedAt: now, updatedAt: now })
      .where(eq(schema.bookings.id, booking.id));

    const [hold] = await tx
      .update(schema.inventoryHolds)
      .set({ status: "converted", convertedAt: now })
      .where(and(eq(schema.inventoryHolds.bookingId, booking.id), eq(schema.inventoryHolds.status, "active")))
      .returning({ id: schema.inventoryHolds.id });

    await audit.emit({ action: "payment.recorded.manual", entity: "payment", entityId: payment.id, actorKind: "admin", actorId: input.confirmedByAdminId, at: now.toISOString() });
    await audit.emit({ action: "booking.confirmed", entity: "booking", entityId: booking.id, actorKind: "admin", actorId: input.confirmedByAdminId, at: now.toISOString() });
    if (hold) await audit.emit({ action: "hold.converted", entity: "inventory_hold", entityId: hold.id, actorKind: "admin", actorId: input.confirmedByAdminId, at: now.toISOString() });

    return { bookingId: booking.id, paymentId: payment.id, holdId: hold?.id ?? null };
  });
}

/**
 * Cancel a booking. Atomically: booking → CANCELLED, hold → released. Dates
 * become bookable again immediately (the availability check reads hold
 * status live). Works whether the hold is still active or already expired.
 */
export async function cancelBooking(
  deps: AdminBookingDeps,
  input: { bookingId: string; cancelledByAdminId: string; reason?: string },
): Promise<{ bookingId: string; holdId: string | null }> {
  const now = deps.now?.() ?? new Date();
  const audit = deps.audit ?? consoleAuditSink;

  return deps.db.transaction(async (tx) => {
    const booking = await tx.query.bookings.findFirst({ where: eq(schema.bookings.id, input.bookingId) });
    if (!booking) throw new BookingError("BOOKING_NOT_PENDING", input.bookingId);
    if (booking.bookingStatus === "CANCELLED" || booking.bookingStatus === "COMPLETED") {
      return { bookingId: booking.id, holdId: null }; // idempotent no-op
    }

    await tx
      .update(schema.bookings)
      .set({ bookingStatus: "CANCELLED", cancelledAt: now, cancelledBy: "admin", updatedAt: now })
      .where(eq(schema.bookings.id, booking.id));

    const [hold] = await tx
      .update(schema.inventoryHolds)
      .set({ status: "released", releasedAt: now })
      .where(and(eq(schema.inventoryHolds.bookingId, booking.id), eq(schema.inventoryHolds.status, "active")))
      .returning({ id: schema.inventoryHolds.id });

    await audit.emit({ action: "booking.cancelled", entity: "booking", entityId: booking.id, actorKind: "admin", actorId: input.cancelledByAdminId, reason: input.reason, at: now.toISOString() });
    if (hold) await audit.emit({ action: "hold.released", entity: "inventory_hold", entityId: hold.id, actorKind: "admin", actorId: input.cancelledByAdminId, at: now.toISOString() });

    return { bookingId: booking.id, holdId: hold?.id ?? null };
  });
}

/**
 * Extend a PENDING_PAYMENT booking's hold. Writes a hold_extensions audit
 * row (previous expiry, new expiry, admin, timestamp) in the same
 * transaction as the update, and mirrors the new expiry onto
 * bookings.hold_expires_at.
 */
export async function extendHold(
  deps: AdminBookingDeps,
  input: { bookingId: string; newExpiresAt: Date; extendedByAdminId: string },
): Promise<{ holdId: string; previousExpiresAt: Date; newExpiresAt: Date }> {
  const now = deps.now?.() ?? new Date();
  const audit = deps.audit ?? consoleAuditSink;

  if (input.newExpiresAt <= now) {
    throw new Error("newExpiresAt must be in the future");
  }

  return deps.db.transaction(async (tx) => {
    const hold = await tx.query.inventoryHolds.findFirst({
      where: and(eq(schema.inventoryHolds.bookingId, input.bookingId), eq(schema.inventoryHolds.status, "active")),
    });
    if (!hold) throw new BookingError("HOLD_NOT_ACTIVE", input.bookingId);

    const previousExpiresAt = hold.expiresAt;

    await tx
      .update(schema.inventoryHolds)
      .set({ expiresAt: input.newExpiresAt })
      .where(eq(schema.inventoryHolds.id, hold.id));

    await tx
      .update(schema.bookings)
      .set({ holdExpiresAt: input.newExpiresAt, updatedAt: now })
      .where(eq(schema.bookings.id, input.bookingId));

    await tx.insert(schema.holdExtensions).values({
      inventoryHoldId: hold.id,
      previousExpiresAt,
      newExpiresAt: input.newExpiresAt,
      extendedByAdminId: input.extendedByAdminId,
    });

    await audit.emit({
      action: "hold.extended",
      entity: "inventory_hold",
      entityId: hold.id,
      actorKind: "admin",
      actorId: input.extendedByAdminId,
      at: now.toISOString(),
      metadata: { previousExpiresAt: previousExpiresAt.toISOString(), newExpiresAt: input.newExpiresAt.toISOString() },
    });

    return { holdId: hold.id, previousExpiresAt, newExpiresAt: input.newExpiresAt };
  });
}

async function internalEarthyUserId(db: Database): Promise<string> {
  const internal = await db.query.users.findFirst({ where: eq(schema.users.id, INTERNAL_EARTHY_USER_ID) });
  if (!internal) {
    throw new BookingError("HOST_NOT_FOUND", `internal Earthy user ${INTERNAL_EARTHY_USER_ID} is not seeded`);
  }
  return internal.id;
}

function isExclusionViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && (err as { code?: string }).code === EXCLUSION_VIOLATION;
}
