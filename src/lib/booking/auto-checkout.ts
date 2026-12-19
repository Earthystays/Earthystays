/**
 * Automatic checkout — Guest Review Automation follow-up.
 *
 * Review-request emails only ever fire off bookings.checked_out_at, which
 * previously only got set by an admin manually moving a booking to
 * CHECKED_OUT in /admin/bookings — so a booking nobody clicked through
 * never entered the review pipeline at all, regardless of how long ago its
 * checkout date passed. This closes that gap: once a booking's checkout
 * DATE has fully elapsed (any time on the day after), a booking currently
 * CHECKED_IN is auto-advanced to CHECKED_OUT via the exact same
 * updateBookingStatus() an admin's manual click goes through, so inventory
 * hold release and audit logging behave identically either way — this is
 * not a parallel status-change code path.
 *
 * Scope is deliberately narrow: only CHECKED_IN bookings qualify. A booking
 * still sitting at CONFIRMED past its checkout date never had a confirmed
 * arrival on record — that's a different problem (a likely no-show, or an
 * admin process gap), and silently assuming they stayed would both
 * mis-record history and send a review request to a guest who may never
 * have shown up. Admins can still resolve those manually (Checked-in,
 * No-show, etc.) exactly as today; this never touches them.
 */
import { and, eq, lt } from "drizzle-orm";
import { getDb, getSql } from "../../db/client";
import * as schema from "../../db/schema";
import type { Database } from "../../db/client";
import { ADMIN_SYSTEM_USER_ID } from "../../db/admin-entity";
import { updateBookingStatus } from "./admin-service";
import { consoleAuditSink, type AuditSink } from "./audit";

/** "YYYY-MM-DD" for `now` — matches the `date` column type of
 *  bookings.check_out, so a lexicographic string comparison is correct. */
function todayDateString(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export async function autoCheckoutDueBookings(
  db: Database,
  opts?: { audit?: AuditSink; now?: () => Date },
): Promise<{ checkedOut: number; failed: number }> {
  const now = opts?.now?.() ?? new Date();
  const audit = opts?.audit ?? consoleAuditSink;
  const cutoff = todayDateString(now);

  const due = await db
    .select({ id: schema.bookings.id })
    .from(schema.bookings)
    .where(
      and(
        eq(schema.bookings.kind, "property"),
        eq(schema.bookings.bookingStatus, "CHECKED_IN"),
        lt(schema.bookings.checkOut, cutoff),
      ),
    );

  let checkedOut = 0;
  let failed = 0;
  for (const booking of due) {
    try {
      await updateBookingStatus(
        { db, audit, now: () => now },
        { bookingId: booking.id, status: "CHECKED_OUT", actorAdminId: ADMIN_SYSTEM_USER_ID },
      );
      checkedOut++;
    } catch (err) {
      failed++;
      console.error(`[auto-checkout] failed to auto-checkout booking ${booking.id}`, err);
    }
  }
  return { checkedOut, failed };
}

/** Arbitrary, unique-within-this-app Postgres advisory-lock key — distinct
 *  from request-service.ts's CRON_LOCK_KEY since these two crons are
 *  logically independent (auto-checkout doesn't need to block the review-
 *  request cron or vice versa), but each needs its own key so overlapping
 *  runs of THIS SAME job don't double-process. */
const CRON_LOCK_KEY = 8_361_2045;

export type AutoCheckoutCronResult =
  | { skipped: true; reason: "lock_held" }
  | { skipped: false; checkedOut: number; failed: number };

export async function runAutoCheckoutCron(): Promise<AutoCheckoutCronResult> {
  const sql = getSql();
  const reserved = await sql.reserve();
  try {
    const [{ locked }] = await reserved`select pg_try_advisory_lock(${CRON_LOCK_KEY}) as locked`;
    if (!locked) return { skipped: true, reason: "lock_held" };
    try {
      const result = await autoCheckoutDueBookings(getDb());
      return { skipped: false, ...result };
    } finally {
      await reserved`select pg_advisory_unlock(${CRON_LOCK_KEY})`;
    }
  } finally {
    reserved.release();
  }
}
