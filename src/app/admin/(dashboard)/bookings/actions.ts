"use server";

/**
 * Admin booking server actions — Phase 1.
 *
 * Thin form-handling wrappers around `src/lib/booking/admin-service.ts`
 * (createAdminBooking / confirmPaymentManually / cancelBooking /
 * extendHold). All money-affecting logic — eligibility, availability,
 * pricing, hold expiry, transactional consistency — lives there; this file
 * only parses FormData, calls it, and does the Next.js-side bookkeeping
 * (admin auth gate, audit log entry, cache revalidation, redirect) exactly
 * like the neighboring `villas/actions.ts` and `approvals/actions.ts`.
 *
 * Two things verified against the real implementations before writing this
 * (not guessed — see the Phase 1 Backend Readiness Report):
 *
 * 1. `requireAdmin()` (src/lib/admin-auth.ts) returns an `AdminSession`
 *    (`{ sid, issuedAt, expiresAt }`) — there is NO per-admin user id on it.
 *    The admin auth model today is a single shared password with anonymous,
 *    per-login sessions; `admin-service.ts`'s `*ByAdminId` params, however,
 *    are real FKs into `users.id` (bookings.created_by_admin_id,
 *    hold_extensions.extended_by_admin_id). Those two facts don't reconcile
 *    on their own, so every `*ByAdminId` argument below uses the
 *    deterministic `ADMIN_SYSTEM_USER_ID` stopgap (src/db/admin-entity.ts) —
 *    see that file for why, and the one-time DB seed it requires.
 *
 * 2. `logAdminAction()` (src/lib/admin-audit.ts) takes a closed `AuditAction`
 *    union and auto-resolves `sid` from the current session when not passed
 *    explicitly (every other action file relies on that — none of them pass
 *    `sid`, so neither does this one). The union has been extended with
 *    `booking.created` / `booking.payment_confirmed` / `booking.cancelled` /
 *    `booking.hold_extended`, following the existing `entity.event` naming
 *    convention (`property.published`, `experience.status_changed`, …).
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { promises as fs } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-audit";
import { notifyGuestOfBookingConfirmation } from "@/lib/notify";
import { getVillaBySlug } from "@/lib/data/villas";
import type { TaxSnapshot } from "@/lib/finance/tax";
import { generateInvoiceForBooking } from "@/lib/invoice/generate-invoice";
import { nightsBetween } from "@/lib/booking/overlap";
import { getDb } from "@/db/client";
import { ADMIN_SYSTEM_USER_ID } from "@/db/admin-entity";
import { rupeesToPaise } from "@/db/schema";
import * as schema from "@/db/schema";
import {
  createAdminBooking,
  confirmPaymentManually,
  cancelBooking,
  extendHold,
  updateBookingStatus,
  generateInvoiceIfConfirmed,
  recordBookingPayment,
  updateInternalNotes,
} from "@/lib/booking/admin-service";
import { BookingError } from "@/lib/booking/errors";
import type { BookingStatus } from "./bookings-table";

type ActionResult = { ok: true } | { ok: false; error?: string };

function revalidateBookingPaths(bookingId?: string) {
  revalidatePath("/admin/bookings");
  if (bookingId) revalidatePath(`/admin/bookings/${bookingId}`);
}

/** Parses a rupee-denominated form field (e.g. "4500.50") into non-negative
 *  integer paise. Throws a human-readable error (surfaced via the ?error=
 *  redirect param) rather than letting a malformed amount reach
 *  admin-service as NaN. Blank/missing is treated as 0 — every money field
 *  on the Create Booking form except pricePerNight is optional. */
function parseRupees(formData: FormData, field: string, { required = false } = {}): number {
  const raw = String(formData.get(field) ?? "").trim();
  if (!raw) {
    if (required) throw new Error(`${field} is required`);
    return 0;
  }
  const rupees = Number(raw);
  if (!Number.isFinite(rupees) || rupees < 0) {
    throw new Error(`${field} must be a non-negative amount, got "${raw}"`);
  }
  return rupeesToPaise(rupees);
}

function bookingErrorMessage(err: unknown): string {
  return err instanceof BookingError
    ? `${err.code}: ${err.message}`
    : err instanceof Error
      ? err.message
      : String(err);
}

function field(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

export async function createAdminBookingAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const propertySlug = field(formData, "propertySlug");
  const checkIn = field(formData, "checkIn");
  const checkOut = field(formData, "checkOut");
  const adultsCount = Number(field(formData, "adultsCount") || "0");
  const childrenCount = Number(field(formData, "childrenCount") || "0");

  const guestFullName = field(formData, "guestFullName");
  const guestPhone = field(formData, "guestPhone");
  const guestWhatsapp = field(formData, "guestWhatsapp");
  const guestEmail = field(formData, "guestEmail");
  const guestAddress = field(formData, "guestAddress");
  const guestCity = field(formData, "guestCity");
  const guestState = field(formData, "guestState");
  const guestCountry = field(formData, "guestCountry");

  const inquiryIdRaw = field(formData, "inquiryId");
  const bookingSourceRaw = field(formData, "bookingSource");
  const internalNotes = field(formData, "internalNotes");

  const advanceReceivedPaise = parseRupees(formData, "advanceReceived");
  const paymentDateRaw = field(formData, "paymentDate");
  const paymentMethodRaw = field(formData, "paymentMethod");
  const paymentReferenceId = field(formData, "paymentReferenceId");
  const paymentNotes = field(formData, "paymentNotes");

  let result;
  try {
    const pricePerNightPaise = parseRupees(formData, "pricePerNight", { required: true });
    const discountPaise = parseRupees(formData, "discountAmount");
    const additionalChargesPaise = parseRupees(formData, "additionalCharges");
    const securityDepositPaise = parseRupees(formData, "securityDeposit");
    const gstEnabled = field(formData, "gstEnabled") === "true";
    const gstRateBps = gstEnabled ? Number(field(formData, "gstRateBps") || "0") : 0;
    if (gstEnabled && (!Number.isInteger(gstRateBps) || gstRateBps < 0)) {
      throw new Error(`gstRateBps must be a non-negative whole number of basis points, got "${field(formData, "gstRateBps")}"`);
    }

    const bookingSourceValues: readonly string[] = schema.bookingSource.enumValues;
    if (!bookingSourceValues.includes(bookingSourceRaw)) {
      throw new Error(`bookingSource must be one of ${bookingSourceValues.join(", ")}, got "${bookingSourceRaw}"`);
    }
    let initialPayment: Parameters<typeof createAdminBooking>[1]["initialPayment"] = null;
    if (advanceReceivedPaise > 0) {
      const paymentMethodValues: readonly string[] = schema.bookingPaymentMethod.enumValues;
      if (!paymentMethodValues.includes(paymentMethodRaw)) {
        throw new Error(`paymentMethod must be one of ${paymentMethodValues.join(", ")}, got "${paymentMethodRaw}"`);
      }
      initialPayment = {
        amountPaise: advanceReceivedPaise,
        paidAt: paymentDateRaw ? new Date(`${paymentDateRaw}T00:00:00.000Z`) : new Date(),
        method: paymentMethodRaw as (typeof schema.bookingPaymentMethod.enumValues)[number],
        referenceId: paymentReferenceId || null,
        notes: paymentNotes || null,
      };
    }

    result = await createAdminBooking(
      { db: getDb() },
      {
        propertySlug,
        checkIn,
        checkOut,
        adultsCount,
        childrenCount,
        guest: {
          fullName: guestFullName,
          phone: guestPhone,
          email: guestEmail || undefined,
          whatsapp: guestWhatsapp || undefined,
          address: guestAddress || undefined,
          city: guestCity || undefined,
          state: guestState || undefined,
          country: guestCountry || undefined,
        },
        pricePerNightPaise,
        discountPaise,
        additionalChargesPaise,
        securityDepositPaise,
        gstEnabled,
        gstRateBps,
        bookingSource: bookingSourceRaw as (typeof schema.bookingSource.enumValues)[number],
        internalNotes: internalNotes || null,
        initialPayment,
        createdByAdminId: ADMIN_SYSTEM_USER_ID,
        inquiryId: inquiryIdRaw || null,
      },
    );
  } catch (err) {
    redirect(`/admin/bookings/new?error=${encodeURIComponent(bookingErrorMessage(err))}`);
  }

  await logAdminAction({
    action: "booking.created",
    entity: "booking",
    entityId: result.bookingId,
    summary: `Booking ${result.bookingNumber} created for ${guestFullName} — ${propertySlug} ${checkIn}→${checkOut}`,
  });

  revalidateBookingPaths(result.bookingId);
  redirect(`/admin/bookings/${result.bookingId}?created=1`);
}

export async function confirmPaymentAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const bookingId = String(formData.get("bookingId") ?? "");

  try {
    await confirmPaymentManually({ db: getDb() }, { bookingId, confirmedByAdminId: ADMIN_SYSTEM_USER_ID });
  } catch (err) {
    redirect(`/admin/bookings/${bookingId}?error=${encodeURIComponent(bookingErrorMessage(err))}`);
  }

  await logAdminAction({
    action: "booking.payment_confirmed",
    entity: "booking",
    entityId: bookingId,
    summary: `Payment manually confirmed for booking ${bookingId}`,
  });

  revalidateBookingPaths(bookingId);
  redirect(`/admin/bookings/${bookingId}?confirmed=1`);
}

export async function cancelBookingAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const bookingId = String(formData.get("bookingId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim() || undefined;

  try {
    await cancelBooking({ db: getDb() }, { bookingId, cancelledByAdminId: ADMIN_SYSTEM_USER_ID, reason });
  } catch (err) {
    redirect(`/admin/bookings/${bookingId}?error=${encodeURIComponent(bookingErrorMessage(err))}`);
  }

  await logAdminAction({
    action: "booking.cancelled",
    entity: "booking",
    entityId: bookingId,
    summary: `Booking ${bookingId} cancelled${reason ? `: ${reason}` : ""}`,
  });

  revalidateBookingPaths(bookingId);
  redirect(`/admin/bookings/${bookingId}?cancelled=1`);
}

export async function extendHoldAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const bookingId = String(formData.get("bookingId") ?? "");
  const hoursRaw = String(formData.get("hours") ?? "").trim();
  const hours = Number(hoursRaw);

  if (!Number.isFinite(hours) || hours <= 0) {
    redirect(`/admin/bookings/${bookingId}?error=${encodeURIComponent("hours must be a positive number")}`);
  }

  const newExpiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

  try {
    await extendHold({ db: getDb() }, { bookingId, newExpiresAt, extendedByAdminId: ADMIN_SYSTEM_USER_ID });
  } catch (err) {
    redirect(`/admin/bookings/${bookingId}?error=${encodeURIComponent(bookingErrorMessage(err))}`);
  }

  await logAdminAction({
    action: "booking.hold_extended",
    entity: "booking",
    entityId: bookingId,
    summary: `Hold extended ${hours}h for booking ${bookingId}, new expiry ${newExpiresAt.toISOString()}`,
  });

  revalidateBookingPaths(bookingId);
  redirect(`/admin/bookings/${bookingId}?extended=1`);
}

/**
 * The three Booking Details page mutations — called directly from client
 * components (not via native `<form action>` navigation), so they return a
 * plain `{ ok, error? }` result instead of redirecting, matching the
 * existing `updateInquiryStatus`/`saveInquiryNote` convention in
 * `inquiries/actions.ts`.
 */
export async function updateBookingStatusAction(bookingId: string, status: BookingStatus): Promise<ActionResult> {
  await requireAdmin();
  const db = getDb();
  try {
    await updateBookingStatus({ db }, { bookingId, status, actorAdminId: ADMIN_SYSTEM_USER_ID });
  } catch (err) {
    return { ok: false, error: bookingErrorMessage(err) };
  }

  // Best-effort, after the status change has already committed — see
  // generateInvoiceIfConfirmed's own doc comment for why this can't live
  // inside updateBookingStatus's transaction.
  await generateInvoiceIfConfirmed({ db }, { bookingId, status });

  await logAdminAction({
    action: "booking.status_changed",
    entity: "booking",
    entityId: bookingId,
    summary: `Booking ${bookingId} status changed to ${status}`,
  });
  revalidateBookingPaths(bookingId);
  return { ok: true };
}

export async function recordBookingPaymentAction(bookingId: string, formData: FormData): Promise<ActionResult> {
  await requireAdmin();

  // The client (payment-ledger.tsx) converts the entered rupee amount to
  // integer paise itself before calling this action — "amount" here is
  // ALREADY paise, unlike the rupee-denominated fields createAdminBookingAction
  // parses above. Do not run this through parseRupees/rupeesToPaise again.
  const amountPaise = Number(field(formData, "amount"));
  const paidAtRaw = field(formData, "paidAt");
  const methodRaw = field(formData, "method");
  const referenceId = field(formData, "referenceId");
  const notes = field(formData, "notes");

  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    return { ok: false, error: "Enter a payment amount greater than zero" };
  }
  const paymentMethodValues: readonly string[] = schema.bookingPaymentMethod.enumValues;
  if (!paymentMethodValues.includes(methodRaw)) {
    return { ok: false, error: `method must be one of ${paymentMethodValues.join(", ")}` };
  }

  try {
    await recordBookingPayment(
      { db: getDb() },
      {
        bookingId,
        amountPaise,
        paidAt: paidAtRaw ? new Date(`${paidAtRaw}T00:00:00.000Z`) : new Date(),
        method: methodRaw as (typeof schema.bookingPaymentMethod.enumValues)[number],
        referenceId: referenceId || null,
        notes: notes || null,
        recordedByAdminId: ADMIN_SYSTEM_USER_ID,
      },
    );
  } catch (err) {
    return { ok: false, error: bookingErrorMessage(err) };
  }

  await logAdminAction({
    action: "booking.payment_recorded",
    entity: "booking",
    entityId: bookingId,
    summary: `Payment of ${amountPaise} paise recorded for booking ${bookingId}`,
  });
  revalidateBookingPaths(bookingId);
  return { ok: true };
}

export async function sendBookingConfirmationEmailAction(bookingId: string): Promise<ActionResult> {
  await requireAdmin();
  const db = getDb();

  const booking = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, bookingId) });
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

  // Fallback generation: normally already done when the booking was
  // Confirmed (generateInvoiceIfConfirmed), but this covers bookings
  // confirmed before this feature shipped, or a prior generation attempt
  // that failed. Idempotent — never regenerates or re-numbers if one
  // already exists.
  let invoiceNumber: string | null = null;
  let invoicePdfBase64: string | null = null;
  try {
    const invoice = await generateInvoiceForBooking(db, booking.id);
    invoiceNumber = invoice.invoiceNumber;
    const pdfPath = path.join(process.cwd(), "public", invoice.pdfUrl.replace(/^\//, ""));
    invoicePdfBase64 = (await fs.readFile(pdfPath)).toString("base64");
  } catch (err) {
    // Don't block the email over a PDF failure — send without the
    // attachment rather than not at all, and log for follow-up.
    console.error(`[bookings/actions] invoice generation/read failed for booking ${booking.id}`, err);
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
    return { ok: false, error: `Email not sent — ${result.error ?? "unknown error"}` };
  }

  await logAdminAction({
    action: "booking.confirmation_email_sent",
    entity: "booking",
    entityId: bookingId,
    summary: `Confirmation email sent to ${guest.email} for booking ${booking.bookingNumber}`,
  });
  // The fallback generateInvoiceForBooking() call above may have just
  // written invoiceNumber/invoicePdfUrl for the first time — revalidate so
  // the detail page's "Download Invoice" link shows up without a manual
  // refresh.
  revalidateBookingPaths(bookingId);
  return { ok: true };
}

export async function updateInternalNotesAction(bookingId: string, notes: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await updateInternalNotes({ db: getDb() }, { bookingId, notes, actorAdminId: ADMIN_SYSTEM_USER_ID });
  } catch (err) {
    return { ok: false, error: bookingErrorMessage(err) };
  }

  await logAdminAction({
    action: "booking.notes_updated",
    entity: "booking",
    entityId: bookingId,
    summary: `Internal notes updated for booking ${bookingId}`,
  });
  revalidateBookingPaths(bookingId);
  return { ok: true };
}
