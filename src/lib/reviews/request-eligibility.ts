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

// Guest consent/number-resolution eligibility now lives in
// src/lib/whatsapp/cloud-api.ts, since booking confirmation (a second,
// non-review feature) needs the exact same check. Re-exported here so
// existing imports in this reviews module keep working unchanged.
export { resolveWhatsappNumber, evaluateWhatsappEligibility, type WhatsappEligibility } from "@/lib/whatsapp/cloud-api";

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
