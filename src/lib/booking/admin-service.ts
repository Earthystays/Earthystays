/**
 * Admin booking service — Phase 1 (manual/offline booking aggregator).
 *
 * Separate from ./service.ts on purpose: ./service.ts is the pre-existing,
 * gateway-oriented, guest-checkout flow (15-minute hold, webhook-verified
 * confirmation, commission-based pricing) — untouched and left dormant for a
 * future online-payment phase. This module is the parallel path for
 * ADMIN-created bookings: flat accommodation/discount/charges pricing (no
 * GST shown), multiple manually-logged payment receipts, and bookings
 * created straight into CONFIRMED (blocking the calendar immediately) since
 * an admin-entered booking already has everything filled in — there's no
 * separate "decide later" step in practice. TENTATIVE/CANCELLED/etc. remain
 * reachable afterward via updateBookingStatus's status dropdown.
 *
 *   createAdminBooking()      → property eligibility + availability check
 *                                (a CONFIRMED booking blocks the calendar, so
 *                                creating one for dates another
 *                                CONFIRMED/CHECKED_IN booking already holds
 *                                fails) + guest find-or-create, then one
 *                                txn: booking (CONFIRMED) + its blocking
 *                                inventory_hold + an optional first
 *                                booking_payments row. Never touches the
 *                                gateway-oriented `payments` table.
 *   confirmPaymentManually()  → LEGACY — part of the dormant gateway flow's
 *                                PENDING_PAYMENT→CONFIRMED transition. Not
 *                                called by the admin Bookings UI.
 *   cancelBooking()           → (one txn) booking→CANCELLED, hold→released
 *                                if one exists. Dates become available
 *                                immediately.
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
import { promises as fs } from "node:fs";
import path from "node:path";
import { and, eq, sql } from "drizzle-orm";
import type { Database } from "../../db/client";
import * as schema from "../../db/schema";
import { INTERNAL_EARTHY_USER_ID } from "../../db/internal-entity";
import { getVillaBySlug } from "../data/villas";
import { buildCancellationSnapshot } from "../finance/cancellation-policies";
import { FINANCE_DEFAULTS } from "../finance/config";
import type { TaxSnapshot } from "../finance/tax";
import { notifyGuestOfBookingConfirmation } from "../notify";
import {
  sendWhatsAppTemplate,
  isWhatsappCloudConfigured,
  evaluateWhatsappEligibility,
  uploadWhatsAppMedia,
  type WhatsAppSendResult,
} from "../whatsapp/cloud-api";
import { computeAdminBookingPricing } from "./admin-pricing";
import { generateInvoiceForBooking } from "../invoice/generate-invoice";
import { type AuditSink, consoleAuditSink } from "./audit";
import { formatBookingNumber } from "./booking-number";
import { BookingError } from "./errors";
import { isDateRangeAvailable, isLiveOnWebsite } from "./eligibility";
import { findOrCreateGuest, type FindOrCreateGuestInput } from "./guest-matching";
import { nightsBetween } from "./overlap";

export { expireHolds as expireStaleHolds } from "./service";

export type AdminBookingDeps = {
  db: Database;
  audit?: AuditSink;
  now?: () => Date;
};

/**
 * Admin Bookings UI — per-night pricing input (NOT Host-Net-Rate/Markup).
 * Accommodation Amount = pricePerNightPaise × nights (computed here, never
 * trusted from the caller, so it can never drift from Price Per Night ×
 * Nights). GST is optional and admin-selected per booking — see
 * src/lib/booking/admin-pricing.ts for the full formula. All figures in
 * integer paise.
 */
export type CreateAdminBookingInput = {
  propertySlug: string;
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  adultsCount: number;
  childrenCount: number;
  guest: FindOrCreateGuestInput;
  pricePerNightPaise: number;
  discountPaise: number;
  additionalChargesPaise: number;
  securityDepositPaise: number;
  gstEnabled: boolean;
  /** Admin-selected rate (5%/18%/custom dropdown); ignored when gstEnabled is false. */
  gstRateBps: number;
  bookingSource: (typeof schema.bookingSource.enumValues)[number];
  internalNotes?: string | null;
  /** Logged as the first booking_payments row when > 0. */
  initialPayment?: {
    amountPaise: number;
    paidAt: Date;
    method: (typeof schema.bookingPaymentMethod.enumValues)[number];
    referenceId?: string | null;
    notes?: string | null;
  } | null;
  createdByAdminId: string;
  inquiryId?: string | null;
};

export type CreateAdminBookingResult = {
  bookingId: string;
  bookingNumber: string;
  guestId: string;
  finalBookingAmountPaise: number;
  remainingBalancePaise: number;
};

/**
 * Creates a booking in CONFIRMED status and immediately blocks the calendar
 * (creates an active inventory_hold) for its dates. A booking entered here
 * already has the guest/pricing/payment filled in by the admin — there is
 * no separate "decide whether to confirm it later" step in practice, so
 * creation itself is the confirmation. This also means a normal availability
 * check runs at creation (same as updateBookingStatus's CONFIRMED
 * transition): creating a second booking for dates an existing
 * CONFIRMED/CHECKED_IN booking already occupies fails with
 * INVENTORY_UNAVAILABLE, exactly as if the admin had tried to Confirm a
 * conflicting Tentative booking by hand. (TENTATIVE/CANCELLED/etc. remain
 * reachable afterward via updateBookingStatus's status dropdown — they're
 * just no longer the creation default.)
 */
export async function createAdminBooking(
  deps: AdminBookingDeps,
  input: CreateAdminBookingInput,
): Promise<CreateAdminBookingResult> {
  const now = deps.now?.() ?? new Date();
  const audit = deps.audit ?? consoleAuditSink;
  const { db } = deps;

  const adultsCount = input.adultsCount;
  const childrenCount = input.childrenCount;
  if (!Number.isInteger(adultsCount) || adultsCount < 1) {
    throw new BookingError("INVALID_GUEST_COUNT", "adultsCount must be >= 1");
  }
  if (!Number.isInteger(childrenCount) || childrenCount < 0) {
    throw new BookingError("INVALID_GUEST_COUNT", "childrenCount must be >= 0");
  }
  for (const [label, value] of [
    ["pricePerNightPaise", input.pricePerNightPaise],
    ["discountPaise", input.discountPaise],
    ["additionalChargesPaise", input.additionalChargesPaise],
    ["securityDepositPaise", input.securityDepositPaise],
  ] as const) {
    if (!Number.isInteger(value) || value < 0) {
      throw new BookingError("INVALID_PRICING", `${label} must be a non-negative integer (paise), got ${value}`);
    }
  }
  if (input.gstEnabled && (!Number.isInteger(input.gstRateBps) || input.gstRateBps < 0)) {
    throw new BookingError("INVALID_PRICING", `gstRateBps must be a non-negative integer, got ${input.gstRateBps}`);
  }

  // ── Eligibility: LIVE ON WEBSITE + BOOKABLE. ──
  const property = await db.query.properties.findFirst({ where: eq(schema.properties.slug, input.propertySlug) });
  if (!property) throw new BookingError("PROPERTY_NOT_FOUND", input.propertySlug);
  if (!property.isBookable || !isLiveOnWebsite(property.slug)) {
    throw new BookingError("PROPERTY_NOT_ELIGIBLE", `${property.slug} is not Live+Bookable`);
  }

  let nights: number;
  try {
    nights = nightsBetween(input.checkIn, input.checkOut);
  } catch (err) {
    throw new BookingError("INVALID_DATES", err instanceof Error ? err.message : String(err));
  }
  if (nights < 1) throw new BookingError("INVALID_DATES", "at least one night required");

  // Creating straight into CONFIRMED means this booking blocks the calendar
  // immediately — so, same as updateBookingStatus's CONFIRMED transition,
  // reject it up front if another CONFIRMED/CHECKED_IN booking already
  // holds these dates.
  const availability = await isDateRangeAvailable(db, property.slug, input.checkIn, input.checkOut, now);
  if (!availability.available) {
    throw new BookingError(
      "INVENTORY_UNAVAILABLE",
      `Those dates are no longer free (conflicts: ${availability.conflictingDates.join(", ")})`,
    );
  }

  // The ONE place accommodation/taxable/GST/final amounts are computed —
  // never trust a client-submitted total, always derive it server-side from
  // Price Per Night × Nights (see src/lib/booking/admin-pricing.ts).
  let pricing;
  try {
    pricing = computeAdminBookingPricing(
      {
        pricePerNightPaise: input.pricePerNightPaise,
        nights,
        discountPaise: input.discountPaise,
        additionalChargesPaise: input.additionalChargesPaise,
        gstEnabled: input.gstEnabled,
        gstRateBps: input.gstRateBps,
      },
      now,
    );
  } catch (err) {
    throw new BookingError("INVALID_PRICING", err instanceof Error ? err.message : String(err));
  }
  const { accommodationAmountPaise, finalBookingAmountPaise, taxSnapshot } = pricing;

  const isInternalInventory = property.hostId == null;
  const hostId = property.hostId ?? (await internalEarthyUserId(db));
  const policyType = property.cancellationPolicy ?? FINANCE_DEFAULTS.propertyCancellationPolicy;

  const holdExpiresAt = new Date(`${input.checkOut}T23:59:59.999Z`);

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
        guestsCount: adultsCount + childrenCount,
        adultsCount,
        childrenCount,
        unitsCount: 1,
        currency: "INR",
        // Accommodation Amount is stored in the pre-existing guest_price_paise
        // column (= pricePerNightPaise × nights, computed above);
        // guest_total_paise mirrors Final Booking Amount (which now includes
        // GST when enabled, same as the gateway flow's guest_total_paise).
        guestPricePaise: accommodationAmountPaise,
        guestTotalPaise: finalBookingAmountPaise,
        pricingEntryMode: "direct_price",
        hostNetRatePaise: null,
        earthyMarkupPaise: null,
        pricePerNightPaise: input.pricePerNightPaise,
        discountPaise: input.discountPaise,
        additionalChargesPaise: input.additionalChargesPaise,
        securityDepositPaise: input.securityDepositPaise,
        finalBookingAmountPaise,
        bookingSource: input.bookingSource,
        internalNotes: input.internalNotes ?? null,
        bookingStatus: "CONFIRMED",
        confirmedAt: now,
        paymentStatus: "UNPAID",
        payoutStatus: "NOT_ELIGIBLE",
        financialStatus: "OPEN",
        cancellationPolicyType: policyType,
        cancellationPolicySnapshot: buildCancellationSnapshot(policyType, now),
        gstRateBps: taxSnapshot.rateBps,
        taxSnapshot,
        isInternalInventory,
        createdByAdminId: input.createdByAdminId,
      })
      .returning({ id: schema.bookings.id });

    await tx.insert(schema.inventoryHolds).values({
      bookingId: booking.id,
      inventoryType: "property",
      inventoryId: property.slug,
      startDate: new Date(`${input.checkIn}T00:00:00.000Z`),
      endDate: new Date(`${input.checkOut}T00:00:00.000Z`),
      unitsCount: 1,
      expiresAt: holdExpiresAt,
      status: "active",
    });

    let paidSoFarPaise = 0;
    if (input.initialPayment && input.initialPayment.amountPaise > 0) {
      const [paymentRecord] = await tx
        .insert(schema.bookingPayments)
        .values({
          bookingId: booking.id,
          amountPaise: input.initialPayment.amountPaise,
          paidAt: input.initialPayment.paidAt,
          method: input.initialPayment.method,
          referenceId: input.initialPayment.referenceId ?? null,
          notes: input.initialPayment.notes ?? null,
          recordedByAdminId: input.createdByAdminId,
        })
        .returning({ id: schema.bookingPayments.id });
      paidSoFarPaise = input.initialPayment.amountPaise;

      const paymentStatus =
        paidSoFarPaise >= finalBookingAmountPaise && finalBookingAmountPaise > 0
          ? "PAID"
          : paidSoFarPaise > 0
            ? "PARTIALLY_PAID"
            : "UNPAID";
      await tx.update(schema.bookings).set({ paymentStatus, updatedAt: now }).where(eq(schema.bookings.id, booking.id));

      await audit.emit({
        action: "payment.created",
        entity: "payment",
        entityId: paymentRecord.id,
        actorKind: "admin",
        actorId: input.createdByAdminId,
        at: now.toISOString(),
        metadata: { amountPaise: input.initialPayment.amountPaise, bookingId: booking.id },
      });
    }

    await audit.emit({
      action: "booking.created",
      entity: "booking",
      entityId: booking.id,
      actorKind: "admin",
      actorId: input.createdByAdminId,
      at: now.toISOString(),
      metadata: { bookingNumber, source: "admin", bookingStatus: "CONFIRMED" },
    });

      return {
        bookingId: booking.id,
        bookingNumber,
        guestId,
        finalBookingAmountPaise,
        remainingBalancePaise: finalBookingAmountPaise - paidSoFarPaise,
      };
    });
  } catch (err) {
    if (isExclusionViolation(err)) {
      throw new BookingError("INVENTORY_UNAVAILABLE", "those dates were just taken by another booking");
    }
    throw err;
  }
}

/** Postgres exclusion-violation SQLSTATE — same guard ./service.ts used for
 *  its own hold inserts; reinstated here since this is the one admin-Bookings
 *  function that creates/reactivates a hold.
 *
 *  Checks both `err.code` (a raw postgres.js PostgresError) and
 *  `err.cause.code` (this drizzle-orm version wraps driver errors in its own
 *  DrizzleQueryError, which carries the real PostgresError as `.cause` rather
 *  than forwarding `.code` onto itself — confirmed empirically against a real
 *  Postgres instance; checking only the top-level `.code` never matches a
 *  real exclusion-constraint violation raised through `db.transaction()`). */
const EXCLUSION_VIOLATION = "23P01";
function isExclusionViolation(err: unknown): boolean {
  const code = (err as { code?: string } | undefined)?.code
    ?? (err as { cause?: { code?: string } } | undefined)?.cause?.code;
  return code === EXCLUSION_VIOLATION;
}

/** Statuses that block the calendar — a hold must exist while a booking is
 *  in one of these, and must not exist (or be released) otherwise. */
const BLOCKING_STATUSES = new Set(["CONFIRMED", "CHECKED_IN"]);

export type UpdateBookingStatusInput = {
  bookingId: string;
  status: (typeof schema.bookingStatus.enumValues)[number];
  actorAdminId: string;
};

/**
 * The admin Bookings UI's real status-change entry point. Any of the 6
 * manual statuses can be set in any order — the only side effect is the
 * inventory_hold: entering CONFIRMED/CHECKED_IN from a non-blocking status
 * checks availability and creates (or reactivates) a blocking hold; leaving
 * CONFIRMED/CHECKED_IN for a non-blocking status releases it. Moving between
 * two blocking statuses, or two non-blocking ones, touches no hold.
 */
export async function updateBookingStatus(
  deps: AdminBookingDeps,
  input: UpdateBookingStatusInput,
): Promise<{ bookingId: string; status: string }> {
  const now = deps.now?.() ?? new Date();
  const audit = deps.audit ?? consoleAuditSink;
  const { db } = deps;

  try {
    return await db.transaction(async (tx) => {
      const booking = await tx.query.bookings.findFirst({ where: eq(schema.bookings.id, input.bookingId) });
      if (!booking) throw new BookingError("BOOKING_NOT_FOUND", input.bookingId);

      const wasBlocking = BLOCKING_STATUSES.has(booking.bookingStatus);
      const willBlock = BLOCKING_STATUSES.has(input.status);

      if (willBlock && !wasBlocking) {
        if (!booking.propertyId || !booking.checkIn || !booking.checkOut) {
          throw new BookingError("INVALID_TARGET", "booking has no property/dates to block");
        }
        const availability = await isDateRangeAvailable(
          db, booking.propertyId, booking.checkIn, booking.checkOut, now,
        );
        if (!availability.available) {
          throw new BookingError(
            "INVENTORY_UNAVAILABLE",
            `Those dates are no longer free (conflicts: ${availability.conflictingDates.join(", ")})`,
          );
        }
        const holdExpiresAt = new Date(`${booking.checkOut}T23:59:59.999Z`);
        const existingHold = await tx.query.inventoryHolds.findFirst({ where: eq(schema.inventoryHolds.bookingId, booking.id) });
        if (existingHold) {
          await tx.update(schema.inventoryHolds)
            .set({ status: "active", expiresAt: holdExpiresAt, releasedAt: null })
            .where(eq(schema.inventoryHolds.id, existingHold.id));
        } else {
          await tx.insert(schema.inventoryHolds).values({
            bookingId: booking.id,
            inventoryType: "property",
            inventoryId: booking.propertyId,
            startDate: new Date(`${booking.checkIn}T00:00:00.000Z`),
            endDate: new Date(`${booking.checkOut}T00:00:00.000Z`),
            unitsCount: 1,
            expiresAt: holdExpiresAt,
            status: "active",
          });
        }
      } else if (!willBlock && wasBlocking) {
        await tx.update(schema.inventoryHolds)
          .set({ status: "released", releasedAt: now })
          .where(and(eq(schema.inventoryHolds.bookingId, booking.id), eq(schema.inventoryHolds.status, "active")));
      }

      const timestampPatch: Partial<typeof schema.bookings.$inferInsert> = {};
      if (input.status === "CONFIRMED") timestampPatch.confirmedAt = now;
      if (input.status === "CHECKED_IN") timestampPatch.checkedInAt = now;
      if (input.status === "CHECKED_OUT") timestampPatch.checkedOutAt = now;
      if (input.status === "CANCELLED") {
        timestampPatch.cancelledAt = now;
        timestampPatch.cancelledBy = "admin";
      }

      await tx.update(schema.bookings)
        .set({ bookingStatus: input.status, updatedAt: now, ...timestampPatch })
        .where(eq(schema.bookings.id, booking.id));

      await audit.emit({
        action: "booking.status_changed",
        entity: "booking",
        entityId: booking.id,
        actorKind: "admin",
        actorId: input.actorAdminId,
        at: now.toISOString(),
        metadata: { from: booking.bookingStatus, to: input.status },
      });

      return { bookingId: booking.id, status: input.status };
    });
  } catch (err) {
    if (isExclusionViolation(err)) {
      throw new BookingError("INVENTORY_UNAVAILABLE", "those dates were just taken by another booking");
    }
    throw err;
  }
}

/**
 * Generate the invoice PDF the moment a booking becomes Confirmed — a pure
 * side effect, no email sent (that stays the admin's own explicit "Email
 * confirmation" click). Called AFTER updateBookingStatus's own transaction
 * commits, never inside it: generateInvoiceForBooking opens its own
 * transaction, and Postgres doesn't support nesting one inside another on
 * the same logical operation. Best-effort — a failure here must not undo
 * the status change that already succeeded; the "Email confirmation" action
 * has its own fallback that generates on demand if this never ran.
 */
export async function generateInvoiceIfConfirmed(
  deps: AdminBookingDeps,
  input: { bookingId: string; status: string },
): Promise<void> {
  if (input.status !== "CONFIRMED") return;
  try {
    await generateInvoiceForBooking(deps.db, input.bookingId, deps.now?.() ?? new Date());
  } catch (err) {
    console.error(`[admin-service] invoice generation failed for booking ${input.bookingId}`, err);
  }
}

export type SendBookingConfirmationEmailResult = {
  ok: boolean;
  error?: string;
  guestEmail?: string;
  bookingNumber?: string;
};

/**
 * Core guest confirmation email send — fetches booking/guest/property/
 * payments, ensures an invoice exists (idempotent, via
 * generateInvoiceForBooking — never regenerates or re-numbers one that
 * already exists), builds the email payload, and sends it. Written once
 * here so it can be shared by BOTH callers below: the automatic
 * on-CONFIRMED send and the admin's manual "Email confirmation" button
 * (src/app/admin/(dashboard)/bookings/actions.ts). Having two separate
 * copies of this payload-building logic is exactly how they'd eventually
 * drift out of sync with each other and with the booking detail page's own
 * figures.
 */
export async function sendBookingConfirmationEmail(
  deps: AdminBookingDeps,
  input: { bookingId: string },
): Promise<SendBookingConfirmationEmailResult> {
  const { db } = deps;
  const now = deps.now?.() ?? new Date();

  const booking = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, input.bookingId) });
  if (!booking || booking.kind !== "property") {
    return { ok: false, error: "Booking not found" };
  }

  const [guest, property, paymentRows] = await Promise.all([
    db.query.users.findFirst({ where: eq(schema.users.id, booking.guestId) }),
    booking.propertyId
      ? db.query.properties.findFirst({ where: eq(schema.properties.slug, booking.propertyId) })
      : Promise.resolve(undefined),
    db.query.bookingPayments.findMany({ where: eq(schema.bookingPayments.bookingId, booking.id) }),
  ]);

  if (!guest?.email) {
    return { ok: false, error: "Guest has no email address on file" };
  }

  const finalAmountPaise = booking.finalBookingAmountPaise ?? booking.guestTotalPaise;
  const paidSoFarPaise = paymentRows.reduce((sum, p) => sum + p.amountPaise, 0);
  const gstRateBps = booking.gstRateBps ?? 0;
  const taxSnapshot = gstRateBps > 0 ? (booking.taxSnapshot as TaxSnapshot) : null;
  // House rules / confirmation note are legacy-JSON villa content (same
  // model the public property page reads), not Postgres `properties` —
  // reused here, never duplicated into a separate booking-system copy.
  const villa = booking.propertyId ? getVillaBySlug(booking.propertyId) : undefined;
  const nights = booking.checkIn && booking.checkOut ? nightsBetween(booking.checkIn, booking.checkOut) : 0;

  let invoiceNumber: string | null = null;
  let invoicePdfBase64: string | null = null;
  try {
    const invoice = await generateInvoiceForBooking(db, booking.id, now);
    invoiceNumber = invoice.invoiceNumber;
    const pdfPath = path.join(process.cwd(), "public", invoice.pdfUrl.replace(/^\//, ""));
    invoicePdfBase64 = (await fs.readFile(pdfPath)).toString("base64");
  } catch (err) {
    // Don't block the email over a PDF failure — send without the
    // attachment rather than not at all, and log for follow-up.
    console.error(`[admin-service] invoice generation/read failed for booking ${booking.id}`, err);
  }

  const result = await notifyGuestOfBookingConfirmation({
    to: guest.email,
    guestName: guest.fullName,
    bookingNumber: booking.bookingNumber,
    propertyName: property?.name ?? booking.propertyId ?? "your stay",
    propertyPlace: property ? [property.city, property.state].filter(Boolean).join(", ") || null : null,
    heroImageUrl: villa?.images?.[0]?.src ?? null,
    checkIn: booking.checkIn ?? "",
    checkOut: booking.checkOut ?? "",
    nights,
    accommodationAmountRupees: booking.guestPricePaise / 100,
    discountRupees: booking.discountPaise / 100,
    additionalChargesRupees: booking.additionalChargesPaise / 100,
    taxableAmountRupees: taxSnapshot ? taxSnapshot.taxableAmountPaise / 100 : null,
    gstRateBps,
    gstAmountRupees: taxSnapshot ? taxSnapshot.gstPaise / 100 : null,
    finalAmountRupees: finalAmountPaise / 100,
    paidRupees: paidSoFarPaise / 100,
    balanceDueRupees: (finalAmountPaise - paidSoFarPaise) / 100,
    securityDepositRupees: booking.securityDepositPaise / 100,
    houseRules: villa?.houseRules,
    confirmationEmailNote: villa?.confirmationEmailNote,
    invoicePdfBase64,
    invoiceNumber,
  });

  if (!result.ok) {
    return { ok: false, error: result.error, guestEmail: guest.email, bookingNumber: booking.bookingNumber };
  }

  await db.update(schema.bookings).set({ confirmationEmailSentAt: now }).where(eq(schema.bookings.id, booking.id));

  return { ok: true, guestEmail: guest.email, bookingNumber: booking.bookingNumber };
}

/**
 * Fires right after a booking is marked CONFIRMED, so the guest no longer
 * depends on the admin remembering to click "Email confirmation"
 * afterward. Only ever auto-sends once per booking — if
 * confirmationEmailSentAt is already set (a prior auto-send, or an earlier
 * manual send), this is a no-op. The manual "Email confirmation" button on
 * the detail page is unaffected and always resends on request; an explicit
 * resend is the only way a guest is sent a second copy.
 */
export async function sendConfirmationEmailIfConfirmed(
  deps: AdminBookingDeps,
  input: { bookingId: string; status: string },
): Promise<void> {
  if (input.status !== "CONFIRMED") return;
  const { db } = deps;
  const existing = await db.query.bookings.findFirst({
    where: eq(schema.bookings.id, input.bookingId),
    columns: { confirmationEmailSentAt: true },
  });
  if (existing?.confirmationEmailSentAt) return;
  try {
    const result = await sendBookingConfirmationEmail(deps, { bookingId: input.bookingId });
    if (!result.ok) {
      console.error(`[admin-service] auto confirmation email failed for booking ${input.bookingId}: ${result.error}`);
    }
  } catch (err) {
    console.error(`[admin-service] auto confirmation email threw for booking ${input.bookingId}`, err);
  }
}

const WA_CONFIRMATION_DATE_FMT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });

function getBookingConfirmationTemplateName(): string {
  return process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE ?? "booking_confirmation";
}

/**
 * Guest-facing WhatsApp counterpart to sendBookingConfirmationEmail — same
 * one-shot send, gated by the guest's WhatsApp opt-in (see
 * evaluateWhatsappEligibility). A SKIP (no consent, no number, Cloud API
 * unconfigured) is recorded as confirmationWhatsappLastError but never
 * blocks the email channel, which is unconditional.
 */
export async function sendBookingConfirmationWhatsApp(
  deps: AdminBookingDeps,
  input: { bookingId: string },
): Promise<WhatsAppSendResult> {
  const { db } = deps;
  const now = deps.now?.() ?? new Date();

  const booking = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, input.bookingId) });
  if (!booking) return { ok: false, error: "Booking not found" };

  const [guest, property] = await Promise.all([
    db.query.users.findFirst({ where: eq(schema.users.id, booking.guestId) }),
    booking.propertyId
      ? db.query.properties.findFirst({ where: eq(schema.properties.slug, booking.propertyId) })
      : Promise.resolve(undefined),
  ]);
  if (!guest) return { ok: false, error: "Guest not found" };

  const eligibility = evaluateWhatsappEligibility(guest, isWhatsappCloudConfigured());
  if (!eligibility.attempt) {
    await db
      .update(schema.bookings)
      .set({ confirmationWhatsappLastError: eligibility.reason, updatedAt: now })
      .where(eq(schema.bookings.id, booking.id));
    return { ok: false, error: eligibility.reason };
  }

  const propertyName = property?.name ?? booking.propertyId ?? "your stay";
  const checkIn = booking.checkIn ? WA_CONFIRMATION_DATE_FMT.format(new Date(booking.checkIn)) : "—";
  const checkOut = booking.checkOut ? WA_CONFIRMATION_DATE_FMT.format(new Date(booking.checkOut)) : "—";

  // Same idempotent generator the email confirmation uses (see
  // sendBookingConfirmationEmail) — never regenerates/re-numbers on repeat
  // calls, so this is a cheap no-op if the invoice already exists.
  let headerDocument: { mediaId: string; filename: string } | undefined;
  try {
    const invoice = await generateInvoiceForBooking(db, booking.id, now);
    const pdfPath = path.join(process.cwd(), "public", invoice.pdfUrl.replace(/^\//, ""));
    const pdfBuffer = await fs.readFile(pdfPath);
    const filename = `${invoice.invoiceNumber.replace(/[^A-Za-z0-9._-]/g, "-")}.pdf`;
    const upload = await uploadWhatsAppMedia(pdfBuffer, filename, "application/pdf");
    if (upload.ok) {
      headerDocument = { mediaId: upload.mediaId, filename };
    } else {
      console.error(`[admin-service] invoice media upload failed for booking ${booking.id}: ${upload.error}`);
    }
  } catch (err) {
    // Don't block the WhatsApp send over an invoice failure — send without
    // the attachment rather than not at all (same policy as the email path).
    console.error(`[admin-service] invoice generation/read failed for WhatsApp confirmation, booking ${booking.id}`, err);
  }

  const result = await sendWhatsAppTemplate({
    to: eligibility.to,
    templateName: getBookingConfirmationTemplateName(),
    bodyParams: [guest.fullName.trim().split(" ")[0] || "there", propertyName, checkIn, checkOut, booking.bookingNumber],
    headerDocument,
  });

  await db
    .update(schema.bookings)
    .set(
      result.ok
        ? { confirmationWhatsappSentAt: now, confirmationWhatsappLastError: null, updatedAt: now }
        : { confirmationWhatsappLastError: (result.error ?? "unknown error").slice(0, 500), updatedAt: now },
    )
    .where(eq(schema.bookings.id, booking.id));

  return result;
}

/** Same auto-fire-once guard as sendConfirmationEmailIfConfirmed, for the
 *  WhatsApp channel. Independent of the email outcome — a guest without
 *  WhatsApp consent still gets their email confirmation as normal. */
export async function sendConfirmationWhatsAppIfConfirmed(
  deps: AdminBookingDeps,
  input: { bookingId: string; status: string },
): Promise<void> {
  if (input.status !== "CONFIRMED") return;
  const { db } = deps;
  const existing = await db.query.bookings.findFirst({
    where: eq(schema.bookings.id, input.bookingId),
    columns: { confirmationWhatsappSentAt: true },
  });
  if (existing?.confirmationWhatsappSentAt) return;
  try {
    const result = await sendBookingConfirmationWhatsApp(deps, { bookingId: input.bookingId });
    if (!result.ok) {
      console.error(`[admin-service] auto confirmation whatsapp skipped/failed for booking ${input.bookingId}: ${result.error}`);
    }
  } catch (err) {
    console.error(`[admin-service] auto confirmation whatsapp threw for booking ${input.bookingId}`, err);
  }
}

export type RecordBookingPaymentInput = {
  bookingId: string;
  amountPaise: number;
  paidAt: Date;
  method: (typeof schema.bookingPaymentMethod.enumValues)[number];
  referenceId?: string | null;
  notes?: string | null;
  recordedByAdminId: string;
};

/** Inserts a booking_payments row and recomputes the booking's paymentStatus
 *  (UNPAID/PARTIALLY_PAID/PAID) from the sum of all payments on record. */
export async function recordBookingPayment(
  deps: AdminBookingDeps,
  input: RecordBookingPaymentInput,
): Promise<{ paymentId: string; paidSoFarPaise: number; balanceDuePaise: number }> {
  const now = deps.now?.() ?? new Date();
  const audit = deps.audit ?? consoleAuditSink;

  if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
    throw new BookingError("INVALID_PRICING", "payment amount must be a positive integer (paise)");
  }

  return deps.db.transaction(async (tx) => {
    const booking = await tx.query.bookings.findFirst({ where: eq(schema.bookings.id, input.bookingId) });
    if (!booking) throw new BookingError("BOOKING_NOT_FOUND", input.bookingId);

    const [payment] = await tx.insert(schema.bookingPayments).values({
      bookingId: booking.id,
      amountPaise: input.amountPaise,
      paidAt: input.paidAt,
      method: input.method,
      referenceId: input.referenceId ?? null,
      notes: input.notes ?? null,
      recordedByAdminId: input.recordedByAdminId,
    }).returning({ id: schema.bookingPayments.id });

    const existing = await tx.query.bookingPayments.findMany({ where: eq(schema.bookingPayments.bookingId, booking.id) });
    const paidSoFarPaise = existing.reduce((sum, p) => sum + p.amountPaise, 0);
    const finalAmountPaise = booking.finalBookingAmountPaise ?? booking.guestTotalPaise;

    const paymentStatus =
      paidSoFarPaise >= finalAmountPaise && finalAmountPaise > 0
        ? "PAID"
        : paidSoFarPaise > 0
          ? "PARTIALLY_PAID"
          : "UNPAID";
    await tx.update(schema.bookings).set({ paymentStatus, updatedAt: now }).where(eq(schema.bookings.id, booking.id));

    await audit.emit({
      action: "booking.payment_recorded",
      entity: "payment",
      entityId: payment.id,
      actorKind: "admin",
      actorId: input.recordedByAdminId,
      at: now.toISOString(),
      metadata: { bookingId: booking.id, amountPaise: input.amountPaise },
    });

    return { paymentId: payment.id, paidSoFarPaise, balanceDuePaise: finalAmountPaise - paidSoFarPaise };
  });
}

/** Trivial field update, no side effects — never guest-visible. */
export async function updateInternalNotes(
  deps: AdminBookingDeps,
  input: { bookingId: string; notes: string; actorAdminId: string },
): Promise<void> {
  const now = deps.now?.() ?? new Date();
  const audit = deps.audit ?? consoleAuditSink;

  const [updated] = await deps.db.update(schema.bookings)
    .set({ internalNotes: input.notes || null, updatedAt: now })
    .where(eq(schema.bookings.id, input.bookingId))
    .returning({ id: schema.bookings.id });
  if (!updated) throw new BookingError("BOOKING_NOT_FOUND", input.bookingId);

  await audit.emit({
    action: "booking.notes_updated",
    entity: "booking",
    entityId: input.bookingId,
    actorKind: "admin",
    actorId: input.actorAdminId,
    at: now.toISOString(),
  });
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
