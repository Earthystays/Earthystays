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
import { eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-audit";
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
  sendBookingConfirmationEmail,
  sendConfirmationEmailIfConfirmed,
  sendBookingConfirmationWhatsApp,
  sendConfirmationWhatsAppIfConfirmed,
  recordBookingPayment,
  updateInternalNotes,
} from "@/lib/booking/admin-service";
import { normalizePhone } from "@/lib/booking/guest-matching";
import { BookingError } from "@/lib/booking/errors";
import { resendReviewRequestLink, revokeReviewRequestLink } from "@/lib/reviews/request-service";
import type { BookingStatus } from "./bookings-table";

type ActionResult = { ok: true } | { ok: false; error?: string };

export type GuestLookupResult =
  | { found: false }
  | {
      found: true;
      fullName: string;
      phone: string | null;
      email: string | null;
      whatsapp: string | null;
      address: string | null;
      city: string | null;
      state: string | null;
      country: string | null;
      bookingsCount: number;
    };

/**
 * Live phone-number lookup for the Create Booking form — as the admin types
 * a phone number, this tells them whether it's an existing guest (with
 * their saved details and a count of previous bookings) or a new one, using
 * the exact same normalizePhone dedup key findOrCreateGuest checks at
 * submit time, so this preview can never disagree with what actually
 * happens on submit.
 */
export async function lookupGuestByPhoneAction(phone: string): Promise<GuestLookupResult> {
  await requireAdmin();
  const normalized = normalizePhone(phone);
  if (!normalized) return { found: false };

  const db = getDb();
  const guest = await db.query.users.findFirst({ where: eq(schema.users.phoneNormalized, normalized) });
  if (!guest) return { found: false };

  const bookings = await db.query.bookings.findMany({
    where: eq(schema.bookings.guestId, guest.id),
    columns: { id: true },
  });

  return {
    found: true,
    fullName: guest.fullName,
    phone: guest.phone,
    email: guest.email.endsWith("@guest.earthystays.internal") ? null : guest.email,
    whatsapp: guest.whatsapp,
    address: guest.address,
    city: guest.city,
    state: guest.state,
    country: guest.country,
    bookingsCount: bookings.length,
  };
}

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

  // Best-effort, right after creation — a booking entered here already has
  // the guest/pricing/payment fully filled in, so it never goes through a
  // separate Tentative→Confirmed step in practice; waiting for that step
  // (sendConfirmationEmailIfConfirmed, which only fires on an explicit
  // status change) meant the email never went out. Sets
  // confirmationEmailSentAt, so IF the booking is later moved to Confirmed
  // via the status dropdown, that guard correctly skips a second send.
  const sendResult = await sendBookingConfirmationEmail({ db: getDb() }, { bookingId: result.bookingId });
  if (!sendResult.ok) {
    console.error(`[bookings/actions] auto confirmation email failed for new booking ${result.bookingId}: ${sendResult.error}`);
  }
  const waResult = await sendBookingConfirmationWhatsApp({ db: getDb() }, { bookingId: result.bookingId });
  if (!waResult.ok) {
    console.error(`[bookings/actions] auto confirmation whatsapp skipped/failed for new booking ${result.bookingId}: ${waResult.error}`);
  }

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

export async function cancelBookingAction(bookingId: string, reason?: string): Promise<ActionResult> {
  await requireAdmin();
  const trimmedReason = reason?.trim() || undefined;

  try {
    await cancelBooking({ db: getDb() }, { bookingId, cancelledByAdminId: ADMIN_SYSTEM_USER_ID, reason: trimmedReason });
  } catch (err) {
    return { ok: false, error: bookingErrorMessage(err) };
  }

  await logAdminAction({
    action: "booking.cancelled",
    entity: "booking",
    entityId: bookingId,
    summary: `Booking ${bookingId} cancelled${trimmedReason ? `: ${trimmedReason}` : ""}`,
  });

  revalidateBookingPaths(bookingId);
  return { ok: true };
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
  // inside updateBookingStatus's transaction. sendConfirmationEmailIfConfirmed
  // runs after it (not instead of it) so the invoice still gets created even
  // if the guest has no email on file and the send itself is skipped.
  await generateInvoiceIfConfirmed({ db }, { bookingId, status });
  await sendConfirmationEmailIfConfirmed({ db }, { bookingId, status });
  await sendConfirmationWhatsAppIfConfirmed({ db }, { bookingId, status });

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

/**
 * Manual "Email confirmation" button on the detail page — always sends,
 * regardless of whether sendConfirmationEmailIfConfirmed already auto-sent
 * one on CONFIRMED. This is the one intentional way to send a guest a
 * second copy (e.g. they say they never got it, or booking details
 * changed), so it never checks confirmationEmailSentAt the way the
 * automatic path does.
 */
export async function sendBookingConfirmationEmailAction(bookingId: string): Promise<ActionResult> {
  await requireAdmin();
  const result = await sendBookingConfirmationEmail({ db: getDb() }, { bookingId });

  if (!result.ok) {
    return { ok: false, error: result.error ? `Email not sent — ${result.error}` : "Email not sent" };
  }

  await logAdminAction({
    action: "booking.confirmation_email_sent",
    entity: "booking",
    entityId: bookingId,
    summary: `Confirmation email sent to ${result.guestEmail} for booking ${result.bookingNumber}`,
  });
  // The service function may have just generated the invoice for the first
  // time — revalidate so the detail page's "Download Invoice" link shows up
  // without a manual refresh.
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

/* ---------------------------------------------------------------------
 * Guest Review Automation (Phase 1) — admin actions on the booking detail
 * page. Same ADMIN_SYSTEM_USER_ID stopgap as every other *ByAdminId field
 * above, for the same reason (no per-admin identity on requireAdmin()'s
 * session today).
 * ------------------------------------------------------------------- */

export type ResendReviewLinkActionResult =
  | { ok: false; error: string }
  | {
      ok: true;
      emailSent: boolean;
      emailError?: string;
      whatsappSent: boolean;
      whatsappSkippedReason?: string;
      whatsappError?: string;
    };

export async function resendReviewRequestLinkAction(bookingId: string): Promise<ResendReviewLinkActionResult> {
  await requireAdmin();
  const result = await resendReviewRequestLink(bookingId, ADMIN_SYSTEM_USER_ID);

  if (result.ok) {
    await logAdminAction({
      action: "review_request.resent",
      entity: "booking",
      entityId: bookingId,
      summary: `Review request link resent (email ${result.emailSent ? "sent" : "failed"}, WhatsApp ${
        result.whatsappSent ? "sent" : result.whatsappSkippedReason ?? "failed"
      })`,
    });
  }
  revalidateBookingPaths(bookingId);
  return result;
}

export async function revokeReviewRequestLinkAction(bookingId: string): Promise<ActionResult> {
  await requireAdmin();
  const result = await revokeReviewRequestLink(bookingId, ADMIN_SYSTEM_USER_ID);
  if (!result.ok) return { ok: false, error: result.error };

  await logAdminAction({
    action: "review_request.revoked",
    entity: "booking",
    entityId: bookingId,
    summary: `Review request link revoked for booking ${bookingId}`,
  });
  revalidateBookingPaths(bookingId);
  return { ok: true };
}

/** Admin-recorded consent for review-request WhatsApp messages (there is no
 *  guest-facing consent flow yet — see users.whatsapp_opt_in). Scoped to
 *  the guest, not the booking, since one guest may have several bookings. */
export async function setGuestWhatsappOptInAction(guestId: string, optIn: boolean): Promise<ActionResult> {
  await requireAdmin();
  await getDb().update(schema.users).set({ whatsappOptIn: optIn }).where(eq(schema.users.id, guestId));

  await logAdminAction({
    action: "user.whatsapp_opt_in_changed",
    entity: "user",
    entityId: guestId,
    summary: `WhatsApp consent ${optIn ? "granted" : "revoked"} for guest ${guestId}`,
  });
  return { ok: true };
}
