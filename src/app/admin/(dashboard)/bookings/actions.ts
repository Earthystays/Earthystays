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
import { requireAdmin } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-audit";
import { getDb } from "@/db/client";
import { ADMIN_SYSTEM_USER_ID } from "@/db/admin-entity";
import {
  createAdminBooking,
  confirmPaymentManually,
  cancelBooking,
  extendHold,
} from "@/lib/booking/admin-service";
import { BookingError } from "@/lib/booking/errors";
import type { PricingInput } from "@/lib/booking/pricing";

function revalidateBookingPaths(bookingId?: string) {
  revalidatePath("/admin/bookings");
  if (bookingId) revalidatePath(`/admin/bookings/${bookingId}`);
}

/** Parses paise-denominated form fields as non-negative integers. Throws a
 *  human-readable error (surfaced via the ?error= redirect param) rather
 *  than letting a malformed amount reach admin-service as NaN. */
function parsePaise(formData: FormData, field: string): number {
  const raw = String(formData.get(field) ?? "").trim();
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${field} must be a non-negative whole number of paise, got "${raw}"`);
  }
  return value;
}

function parsePricingInput(formData: FormData): PricingInput {
  const mode = String(formData.get("pricingMode") ?? "");
  if (mode === "host_net_plus_markup") {
    return {
      mode,
      hostNetRatePaise: parsePaise(formData, "hostNetRatePaise"),
      earthyMarkupPaise: parsePaise(formData, "earthyMarkupPaise"),
    };
  }
  if (mode === "direct_price") {
    return {
      mode,
      guestPricePaise: parsePaise(formData, "guestPricePaise"),
    };
  }
  throw new Error(`pricingMode must be "host_net_plus_markup" or "direct_price", got "${mode}"`);
}

function bookingErrorMessage(err: unknown): string {
  return err instanceof BookingError
    ? `${err.code}: ${err.message}`
    : err instanceof Error
      ? err.message
      : String(err);
}

export async function createAdminBookingAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const propertySlug = String(formData.get("propertySlug") ?? "").trim();
  const checkIn = String(formData.get("checkIn") ?? "").trim();
  const checkOut = String(formData.get("checkOut") ?? "").trim();
  const guestsCount = Number(formData.get("guestsCount") ?? "0");
  const guestFullName = String(formData.get("guestFullName") ?? "").trim();
  const guestPhone = String(formData.get("guestPhone") ?? "").trim();
  const guestEmail = String(formData.get("guestEmail") ?? "").trim();
  const inquiryIdRaw = String(formData.get("inquiryId") ?? "").trim();
  const holdHoursRaw = String(formData.get("holdHours") ?? "").trim();

  let result;
  try {
    const pricing = parsePricingInput(formData);
    result = await createAdminBooking(
      { db: getDb() },
      {
        propertySlug,
        checkIn,
        checkOut,
        guestsCount,
        guest: { fullName: guestFullName, phone: guestPhone, email: guestEmail },
        pricing,
        createdByAdminId: ADMIN_SYSTEM_USER_ID,
        inquiryId: inquiryIdRaw || null,
        holdExpiresAt: holdHoursRaw
          ? new Date(Date.now() + Number(holdHoursRaw) * 60 * 60 * 1000)
          : undefined,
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
