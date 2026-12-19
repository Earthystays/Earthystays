/**
 * Completed-booking review eligibility. Phase 2 (Guest Review Automation).
 *
 * Links a signed-in self-serve website account — src/lib/data/users.ts, a
 * JSON-backed identity system used for site login/wishlist/messaging — to a
 * completed stay recorded in the Postgres `bookings`/`users` tables used by
 * the admin booking system. There is no foreign key between the two: a
 * guest's site account and their admin-recorded guest profile are created
 * independently and may not even share an id. Email (lower-cased) is the
 * only field both sides reliably share, so that's the match key here.
 *
 * `CHECKED_OUT` is the terminal state the current admin Bookings UI uses;
 * `COMPLETED` is kept too since it's the dormant gateway-checkout flow's own
 * terminal state (src/lib/booking/service.ts) — a booking could in principle
 * reach either, and both represent a finished stay for review purposes.
 */
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db/client";

const COMPLETED_STATUSES = ["CHECKED_OUT", "COMPLETED"] as const;

export type CompletedBookingMatch = {
  bookingId: string;
  /** "YYYY-MM-DD", when known — used to auto-fill the review's stay month. */
  checkIn: string | null;
};

/**
 * The guest's most recent completed stay at this property/experience, if
 * any. Exactly one of villaSlug/experienceSlug should be set, matching the
 * mutually-exclusive villa-vs-experience review target elsewhere in this
 * codebase. Never throws on a missing match — returns null.
 */
export async function findCompletedBookingForReview(input: {
  email: string;
  villaSlug?: string;
  experienceSlug?: string;
}): Promise<CompletedBookingMatch | null> {
  const normalizedEmail = input.email.trim().toLowerCase();
  if (!normalizedEmail) return null;

  const db = getDb();

  const guestUsers = await db.query.users.findMany({
    where: sql`lower(${schema.users.email}) = ${normalizedEmail}`,
    columns: { id: true },
  });
  if (guestUsers.length === 0) return null;
  const guestIds = guestUsers.map((u) => u.id);

  const conditions = [
    inArray(schema.bookings.guestId, guestIds),
    inArray(schema.bookings.bookingStatus, COMPLETED_STATUSES),
  ];
  if (input.villaSlug) conditions.push(eq(schema.bookings.propertyId, input.villaSlug));
  if (input.experienceSlug) conditions.push(eq(schema.bookings.experienceId, input.experienceSlug));

  const booking = await db.query.bookings.findFirst({
    where: and(...conditions),
    orderBy: desc(schema.bookings.checkedOutAt),
  });
  if (!booking) return null;
  return { bookingId: booking.id, checkIn: booking.checkIn ?? null };
}

/**
 * Same check, but reduced to a plain boolean and fail-closed on any error —
 * for use in page rendering (villa/experience detail pages), which must
 * never 500 just because the eligibility lookup hiccuped. The write action
 * (src/app/api/reviews/route.ts) uses findCompletedBookingForReview directly
 * instead, since refusing a POST on error is the correct, visible behavior
 * there.
 */
export async function canGuestReview(input: {
  email: string;
  villaSlug?: string;
  experienceSlug?: string;
}): Promise<boolean> {
  try {
    return (await findCompletedBookingForReview(input)) !== null;
  } catch (err) {
    console.error("[review-eligibility] lookup failed — hiding Write a review", err);
    return false;
  }
}
