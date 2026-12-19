/**
 * Pure decision helpers for review-request automation. Phase 1.
 *
 * Deliberately free of DB/fetch calls so they're unit-testable without a
 * database — request-service.ts is the thin, untested-by-necessity glue
 * that calls these with real rows.
 */

/** A channel is never retried forever — after this many attempts without a
 *  success, it's left failed (surfaced in admin) rather than retried on
 *  every future cron pass. Does not apply to a channel that was SKIPPED
 *  (e.g. no WhatsApp consent) rather than attempted — see
 *  evaluateWhatsappEligibility, which never increments attempt counts for
 *  a skip, so consent granted later still gets a first real attempt. */
export const MAX_SEND_ATTEMPTS = 5;

const DAY_MS = 24 * 60 * 60 * 1000;

/** checkout + validityDays — the review link's fixed expiry. */
export function computeExpiresAt(checkedOutAt: Date, validityDays: number): Date {
  return new Date(checkedOutAt.getTime() + validityDays * DAY_MS);
}

/** Whether a channel should be (re)attempted right now: never attempted a
 *  successful send yet, and hasn't exhausted its retry budget. */
export function canAttemptChannel(sentAt: Date | null, attemptCount: number): boolean {
  return sentAt === null && attemptCount < MAX_SEND_ATTEMPTS;
}

/** Same number on file as the booking-detail admin UI already prefers:
 *  the dedicated WhatsApp number, falling back to the plain phone. */
export function resolveWhatsappNumber(guest: { whatsapp?: string | null; phone?: string | null }): string | null {
  const wa = guest.whatsapp?.trim();
  if (wa) return wa;
  const phone = guest.phone?.trim();
  return phone || null;
}

export type WhatsappEligibility =
  | { attempt: true; to: string }
  | { attempt: false; reason: string };

/**
 * Requirement: "WhatsApp messages must only be sent where guest consent is
 * available. Email should work independently as an alternative channel."
 * Consent absence (or no number, or the Cloud API being unconfigured) is a
 * SKIP, not a failure — callers must not count it against attempt_count, so
 * that consent granted later still gets a genuine first attempt.
 */
export function evaluateWhatsappEligibility(
  guest: { whatsappOptIn: boolean; whatsapp?: string | null; phone?: string | null },
  cloudConfigured: boolean,
): WhatsappEligibility {
  if (!cloudConfigured) {
    return { attempt: false, reason: "WhatsApp Cloud API is not configured on this server" };
  }
  if (!guest.whatsappOptIn) {
    return { attempt: false, reason: "Guest has not consented to WhatsApp messages" };
  }
  const to = resolveWhatsappNumber(guest);
  if (!to) {
    return { attempt: false, reason: "No WhatsApp number on file for guest" };
  }
  return { attempt: true, to };
}

/**
 * Every phase (initial, first reminder, final reminder) is timed off the
 * SAME fixed anchor — the booking's checked_out_at snapshot stored on the
 * review_requests row — not off whether an earlier phase's send actually
 * succeeded. A slow Resend outage delaying the initial email by a day
 * never pushes the reminder schedule back by a day too; each phase just
 * independently becomes due (and is retried up to MAX_SEND_ATTEMPTS) once
 * its own fixed point in time arrives.
 */
export function isDueSince(anchor: Date, delayHours: number, now: Date): boolean {
  return now.getTime() - anchor.getTime() >= delayHours * 60 * 60 * 1000;
}
