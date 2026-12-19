/**
 * Review-request automation service. Phase 1 (Guest Review Automation).
 *
 * Three emails ever go out per booking, each timed off the SAME fixed
 * checked_out_at snapshot (not off when an earlier phase actually
 * succeeded — see isDueSince in request-eligibility.ts):
 *   1. Initial request    — ~2-3h after checkout
 *   2. First reminder     — 48h after checkout
 *   3. Final reminder     — 5 days after checkout, email-only
 * All three stop immediately, permanently, the moment review_id is set.
 *
 * Entry points:
 *   runReviewRequestCron()        — called by /api/cron/send-review-requests.
 *                                    Creates missing requests, then retries
 *                                    any unsent send on all three phases.
 *                                    Whole-run exclusive via a Postgres
 *                                    advisory lock (requirement: "proper
 *                                    concurrency protection").
 *   resolveReviewRequestByToken() — the public /review/[token] page.
 *   submitReviewForToken()        — the public submit endpoint. Delegates
 *                                    the actual review write to the EXISTING
 *                                    submitReview() in src/lib/data/reviews.ts
 *                                    — there remains exactly one
 *                                    review-creation code path.
 *   resendReviewRequestLink() /
 *   revokeReviewRequestLink()     — admin actions (booking detail page).
 *
 * Idempotency/concurrency notes:
 *   - One row per booking (DB-unique on booking_id) — row creation uses
 *     ON CONFLICT DO NOTHING, so two overlapping cron runs can never create
 *     two rows for the same booking even if the advisory lock were somehow
 *     bypassed.
 *   - Each channel × phase only sends while its own `*_sent_at IS NULL` and
 *     `*_attempt_count < MAX_SEND_ATTEMPTS` — a channel that already
 *     succeeded is never re-sent, satisfying "never duplicate successful
 *     messages, even if cron runs multiple times or overlaps."
 *   - A failed channel is retried on the next pass without affecting the
 *     OTHER channel — they're tracked and attempted completely independently.
 *   - Guest submission is claimed atomically (see submitReviewForToken) so a
 *     double-click can't create two StoredReview rows for one booking.
 */
import { and, eq, gt, isNull, isNotNull, lt, lte, gte, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, getSql, schema, type Database } from "@/db/client";
import { getVillaBySlug } from "@/lib/data/villas";
import { propertyPath } from "@/lib/property-url";
import { appOrigin, notifyGuestOfReviewRequest, notifyGuestOfReviewReminder, type SendEmailResult } from "@/lib/notify";
import { submitReview, type CategoryRatings } from "@/lib/data/reviews";
import { sendReviewWhatsAppTemplate, type WhatsAppSendResult } from "./review-whatsapp";
import { generateReviewToken, hashReviewToken, encryptReviewToken, decryptReviewToken } from "./request-tokens";
import {
  MAX_SEND_ATTEMPTS,
  canAttemptChannel,
  computeExpiresAt,
  evaluateWhatsappEligibility,
  isDueSince,
  type WhatsappEligibility,
} from "./request-eligibility";

/* ─────────────────────────── configuration ─────────────────────────── */

function getInitialDelayHours(): number {
  const n = Number(process.env.REVIEW_REQUEST_INITIAL_DELAY_HOURS ?? 2);
  return Number.isFinite(n) && n >= 0 ? n : 2;
}

function getReminderDelayHours(): number {
  const n = Number(process.env.REVIEW_REQUEST_REMINDER_DELAY_HOURS ?? 48);
  return Number.isFinite(n) && n >= 0 ? n : 48;
}

function getFinalReminderDelayHours(): number {
  const n = Number(process.env.REVIEW_REQUEST_FINAL_REMINDER_DELAY_HOURS ?? 120);
  return Number.isFinite(n) && n >= 0 ? n : 120;
}

function getLinkValidityDays(): number {
  const n = Number(process.env.REVIEW_LINK_VALIDITY_DAYS ?? 30);
  return Number.isFinite(n) && n > 0 ? n : 30;
}

/** Optional safety valve for first deploy: bookings checked out before this
 *  instant are never auto-processed by the cron (admin can still use
 *  "resend" on them individually). Unset (default) = process everything
 *  eligible, per the explicit requirement not to miss bookings. */
function getMinCheckoutAtCutoff(): Date | null {
  const raw = process.env.REVIEW_REQUEST_MIN_CHECKOUT_AT;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isWhatsappCloudConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_CLOUD_PHONE_ID);
}

function getReviewRequestTemplateName(): string {
  return process.env.WHATSAPP_REVIEW_REQUEST_TEMPLATE ?? "review_request";
}

function getReviewReminderTemplateName(): string {
  return process.env.WHATSAPP_REVIEW_REMINDER_TEMPLATE ?? "review_reminder";
}

function reviewLinkUrl(token: string): string {
  return `${appOrigin()}/review/${token}`;
}

/* ─────────────────────────── shared context ─────────────────────────── */

type RequestContext = {
  guest: {
    id: string;
    fullName: string;
    email: string;
    whatsapp: string | null;
    phone: string | null;
    whatsappOptIn: boolean;
  };
  propertyId: string;
  propertyName: string;
  propertyPlace: string | null;
  heroImageUrl: string | null;
  propertyPagePath: string;
};

async function loadRequestContext(db: Database, bookingId: string): Promise<RequestContext | null> {
  const booking = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, bookingId) });
  if (!booking || !booking.propertyId) return null;
  const guest = await db.query.users.findFirst({ where: eq(schema.users.id, booking.guestId) });
  if (!guest) return null;
  const villa = getVillaBySlug(booking.propertyId);
  return {
    guest: {
      id: guest.id,
      fullName: guest.fullName,
      email: guest.email,
      whatsapp: guest.whatsapp,
      phone: guest.phone,
      whatsappOptIn: guest.whatsappOptIn,
    },
    propertyId: booking.propertyId,
    propertyName: villa?.name ?? booking.propertyId,
    propertyPlace: villa ? [villa.city, villa.state].filter(Boolean).join(", ") || null : null,
    heroImageUrl: villa?.images?.[0]?.src ?? null,
    propertyPagePath: villa ? propertyPath(villa) : "/villas",
  };
}

function firstName(fullName: string): string {
  return fullName.trim().split(" ")[0] || "there";
}

/* ───────────────────── per-channel outcome → DB patch ──────────────────
 * Small, local, intentionally duplicated per column-group rather than one
 * generic "patch builder" — four short blocks are clearer than a column-name
 * parameterized abstraction over Drizzle's typed `set()`. */

function emailOutcomePatch(result: SendEmailResult, now: Date) {
  return result.ok
    ? { emailSentAt: now, emailAttemptCount: sql`${schema.reviewRequests.emailAttemptCount} + 1`, emailLastError: null }
    : {
        emailAttemptCount: sql`${schema.reviewRequests.emailAttemptCount} + 1`,
        emailLastError: (result.error ?? "unknown error").slice(0, 500),
      };
}

function whatsappOutcomePatch(eligibility: WhatsappEligibility, result: WhatsAppSendResult | null, now: Date) {
  if (!eligibility.attempt) {
    // Skip — never counted as an attempt, so consent granted later still gets a real try.
    return { whatsappLastError: eligibility.reason };
  }
  return result?.ok
    ? { whatsappSentAt: now, whatsappAttemptCount: sql`${schema.reviewRequests.whatsappAttemptCount} + 1`, whatsappLastError: null }
    : {
        whatsappAttemptCount: sql`${schema.reviewRequests.whatsappAttemptCount} + 1`,
        whatsappLastError: (result?.error ?? "unknown error").slice(0, 500),
      };
}

function reminderEmailOutcomePatch(result: SendEmailResult, now: Date) {
  return result.ok
    ? {
        reminderEmailSentAt: now,
        reminderEmailAttemptCount: sql`${schema.reviewRequests.reminderEmailAttemptCount} + 1`,
        reminderEmailLastError: null,
      }
    : {
        reminderEmailAttemptCount: sql`${schema.reviewRequests.reminderEmailAttemptCount} + 1`,
        reminderEmailLastError: (result.error ?? "unknown error").slice(0, 500),
      };
}

function reminderWhatsappOutcomePatch(eligibility: WhatsappEligibility, result: WhatsAppSendResult | null, now: Date) {
  if (!eligibility.attempt) {
    return { reminderWhatsappLastError: eligibility.reason };
  }
  return result?.ok
    ? {
        reminderWhatsappSentAt: now,
        reminderWhatsappAttemptCount: sql`${schema.reviewRequests.reminderWhatsappAttemptCount} + 1`,
        reminderWhatsappLastError: null,
      }
    : {
        reminderWhatsappAttemptCount: sql`${schema.reviewRequests.reminderWhatsappAttemptCount} + 1`,
        reminderWhatsappLastError: (result?.error ?? "unknown error").slice(0, 500),
      };
}

/** Final reminder (5 days) is email-only this phase — no WhatsApp variant. */
function finalEmailOutcomePatch(result: SendEmailResult, now: Date) {
  return result.ok
    ? {
        finalEmailSentAt: now,
        finalEmailAttemptCount: sql`${schema.reviewRequests.finalEmailAttemptCount} + 1`,
        finalEmailLastError: null,
      }
    : {
        finalEmailAttemptCount: sql`${schema.reviewRequests.finalEmailAttemptCount} + 1`,
        finalEmailLastError: (result.error ?? "unknown error").slice(0, 500),
      };
}

/* ───────────────────────────── cron passes ──────────────────────────── */

/** Pass 1 — create a row for every eligible CHECKED_OUT booking that
 *  doesn't have one yet. No upper bound on how old the booking is (only a
 *  lower bound via REVIEW_REQUEST_INITIAL_DELAY_HOURS / the optional
 *  REVIEW_REQUEST_MIN_CHECKOUT_AT cutoff) — a slow or paused cron never
 *  permanently loses a booking the way a fixed 2–3h WINDOW would. */
async function createMissingRequests(db: Database): Promise<number> {
  const cutoff = new Date(Date.now() - getInitialDelayHours() * 60 * 60 * 1000);
  const minCheckoutAt = getMinCheckoutAtCutoff();

  const conditions = [
    eq(schema.bookings.bookingStatus, "CHECKED_OUT"),
    isNotNull(schema.bookings.checkedOutAt),
    lte(schema.bookings.checkedOutAt, cutoff),
    isNull(schema.reviewRequests.id),
  ];
  if (minCheckoutAt) conditions.push(gte(schema.bookings.checkedOutAt, minCheckoutAt));

  const candidates = await db
    .select({ id: schema.bookings.id, checkedOutAt: schema.bookings.checkedOutAt })
    .from(schema.bookings)
    .leftJoin(schema.reviewRequests, eq(schema.reviewRequests.bookingId, schema.bookings.id))
    .where(and(...conditions));

  let created = 0;
  for (const candidate of candidates) {
    if (!candidate.checkedOutAt) continue;
    const token = generateReviewToken();
    const inserted = await db
      .insert(schema.reviewRequests)
      .values({
        bookingId: candidate.id,
        tokenHash: hashReviewToken(token),
        tokenEncrypted: encryptReviewToken(token),
        expiresAt: computeExpiresAt(candidate.checkedOutAt, getLinkValidityDays()),
        checkedOutAt: candidate.checkedOutAt,
      })
      .onConflictDoNothing({ target: schema.reviewRequests.bookingId })
      .returning({ id: schema.reviewRequests.id });
    if (inserted.length > 0) created++;
  }
  return created;
}

type SendPassCounts = {
  emailSent: number;
  emailFailed: number;
  whatsappSent: number;
  whatsappFailed: number;
  whatsappSkipped: number;
};

function emptyCounts(): SendPassCounts {
  return { emailSent: 0, emailFailed: 0, whatsappSent: 0, whatsappFailed: 0, whatsappSkipped: 0 };
}

/** Pass 2 — (re)try the initial request on every row that hasn't
 *  successfully sent on a given channel yet and hasn't exhausted its retry
 *  budget on that channel. Covers brand-new rows AND rows whose previous
 *  attempt failed — there is no separate "retry" code path. */
async function sendInitialRequests(db: Database): Promise<SendPassCounts> {
  const now = new Date();
  const rows = await db.query.reviewRequests.findMany({
    where: and(
      isNull(schema.reviewRequests.reviewId),
      isNull(schema.reviewRequests.revokedAt),
      gt(schema.reviewRequests.expiresAt, now),
      or(
        and(isNull(schema.reviewRequests.emailSentAt), lt(schema.reviewRequests.emailAttemptCount, MAX_SEND_ATTEMPTS)),
        and(isNull(schema.reviewRequests.whatsappSentAt), lt(schema.reviewRequests.whatsappAttemptCount, MAX_SEND_ATTEMPTS)),
      ),
    ),
  });

  const counts = emptyCounts();
  for (const row of rows) {
    const ctx = await loadRequestContext(db, row.bookingId);
    if (!ctx) continue; // booking/guest/property vanished — nothing sendable
    const token = decryptReviewToken(row.tokenEncrypted);
    if (!token) {
      console.error(`[review-requests] could not decrypt token for row ${row.id} (SESSION_SECRET changed?) — skipping`);
      continue;
    }
    const reviewUrl = reviewLinkUrl(token);
    const patch: Record<string, unknown> = { updatedAt: now };

    if (canAttemptChannel(row.emailSentAt, row.emailAttemptCount)) {
      const result = await notifyGuestOfReviewRequest({
        to: ctx.guest.email,
        guestName: ctx.guest.fullName,
        propertyName: ctx.propertyName,
        propertyPlace: ctx.propertyPlace,
        heroImageUrl: ctx.heroImageUrl,
        reviewUrl,
      });
      Object.assign(patch, emailOutcomePatch(result, now));
      if (result.ok) counts.emailSent++;
      else counts.emailFailed++;
    }

    if (canAttemptChannel(row.whatsappSentAt, row.whatsappAttemptCount)) {
      const eligibility = evaluateWhatsappEligibility(ctx.guest, isWhatsappCloudConfigured());
      const result = eligibility.attempt
        ? await sendReviewWhatsAppTemplate({
            to: eligibility.to,
            templateName: getReviewRequestTemplateName(),
            bodyParams: [firstName(ctx.guest.fullName), ctx.propertyName, reviewUrl],
          })
        : null;
      Object.assign(patch, whatsappOutcomePatch(eligibility, result, now));
      if (!eligibility.attempt) counts.whatsappSkipped++;
      else if (result?.ok) counts.whatsappSent++;
      else counts.whatsappFailed++;
    }

    await db.update(schema.reviewRequests).set(patch).where(eq(schema.reviewRequests.id, row.id));
  }
  return counts;
}

/** Pass 3 — the first reminder, due 48h after checkout (fixed — not off
 *  whether the initial send actually succeeded). Only considers rows with
 *  no submitted review; same per-channel retry semantics as the initial
 *  send. */
async function sendFirstReminders(db: Database): Promise<SendPassCounts> {
  const now = new Date();
  const reminderDelayHours = getReminderDelayHours();

  const rows = await db.query.reviewRequests.findMany({
    where: and(
      isNull(schema.reviewRequests.reviewId),
      isNull(schema.reviewRequests.revokedAt),
      gt(schema.reviewRequests.expiresAt, now),
      or(
        and(
          isNull(schema.reviewRequests.reminderEmailSentAt),
          lt(schema.reviewRequests.reminderEmailAttemptCount, MAX_SEND_ATTEMPTS),
        ),
        and(
          isNull(schema.reviewRequests.reminderWhatsappSentAt),
          lt(schema.reviewRequests.reminderWhatsappAttemptCount, MAX_SEND_ATTEMPTS),
        ),
      ),
    ),
  });

  const counts = emptyCounts();
  for (const row of rows) {
    if (!isDueSince(row.checkedOutAt, reminderDelayHours, now)) continue;

    const ctx = await loadRequestContext(db, row.bookingId);
    if (!ctx) continue;
    const token = decryptReviewToken(row.tokenEncrypted);
    if (!token) continue;
    const reviewUrl = reviewLinkUrl(token);
    const patch: Record<string, unknown> = { updatedAt: now, status: "reminded" as const };

    if (canAttemptChannel(row.reminderEmailSentAt, row.reminderEmailAttemptCount)) {
      const result = await notifyGuestOfReviewReminder({
        to: ctx.guest.email,
        guestName: ctx.guest.fullName,
        propertyName: ctx.propertyName,
        propertyPlace: ctx.propertyPlace,
        heroImageUrl: ctx.heroImageUrl,
        reviewUrl,
      });
      Object.assign(patch, reminderEmailOutcomePatch(result, now));
      if (result.ok) counts.emailSent++;
      else counts.emailFailed++;
    }

    if (canAttemptChannel(row.reminderWhatsappSentAt, row.reminderWhatsappAttemptCount)) {
      const eligibility = evaluateWhatsappEligibility(ctx.guest, isWhatsappCloudConfigured());
      const result = eligibility.attempt
        ? await sendReviewWhatsAppTemplate({
            to: eligibility.to,
            templateName: getReviewReminderTemplateName(),
            bodyParams: [firstName(ctx.guest.fullName), ctx.propertyName, reviewUrl],
          })
        : null;
      Object.assign(patch, reminderWhatsappOutcomePatch(eligibility, result, now));
      if (!eligibility.attempt) counts.whatsappSkipped++;
      else if (result?.ok) counts.whatsappSent++;
      else counts.whatsappFailed++;
    }

    await db.update(schema.reviewRequests).set(patch).where(eq(schema.reviewRequests.id, row.id));
  }
  return counts;
}

type FinalPassCounts = { emailSent: number; emailFailed: number };

/** Pass 4 — the final reminder, due 5 days after checkout. Email-only (no
 *  WhatsApp this phase). This is the 3rd and last email a booking can ever
 *  get — there is no further phase after this one. */
async function sendFinalReminders(db: Database): Promise<FinalPassCounts> {
  const now = new Date();
  const finalDelayHours = getFinalReminderDelayHours();

  const rows = await db.query.reviewRequests.findMany({
    where: and(
      isNull(schema.reviewRequests.reviewId),
      isNull(schema.reviewRequests.revokedAt),
      gt(schema.reviewRequests.expiresAt, now),
      isNull(schema.reviewRequests.finalEmailSentAt),
      lt(schema.reviewRequests.finalEmailAttemptCount, MAX_SEND_ATTEMPTS),
    ),
  });

  const counts: FinalPassCounts = { emailSent: 0, emailFailed: 0 };
  for (const row of rows) {
    if (!isDueSince(row.checkedOutAt, finalDelayHours, now)) continue;

    const ctx = await loadRequestContext(db, row.bookingId);
    if (!ctx) continue;
    const token = decryptReviewToken(row.tokenEncrypted);
    if (!token) continue;
    const reviewUrl = reviewLinkUrl(token);

    const result = await notifyGuestOfReviewReminder({
      to: ctx.guest.email,
      guestName: ctx.guest.fullName,
      propertyName: ctx.propertyName,
      propertyPlace: ctx.propertyPlace,
      heroImageUrl: ctx.heroImageUrl,
      reviewUrl,
    });
    const patch: Record<string, unknown> = { updatedAt: now, ...finalEmailOutcomePatch(result, now) };
    if (result.ok) counts.emailSent++;
    else counts.emailFailed++;

    await db.update(schema.reviewRequests).set(patch).where(eq(schema.reviewRequests.id, row.id));
  }
  return counts;
}

/* ───────────────────────── concurrency / entrypoint ─────────────────── */

/** Arbitrary, unique-within-this-app Postgres advisory-lock key for this
 *  one cron job. Session-scoped (held on a single reserved connection for
 *  the run's duration), so a second overlapping invocation of the SAME job
 *  (a slow run still going when the next scheduled tick fires) finds the
 *  lock held and returns immediately instead of double-processing rows —
 *  this is the "proper concurrency protection" the cron route relies on.
 *  Any future unrelated advisory-lock use in this codebase must pick a
 *  different constant. */
const CRON_LOCK_KEY = 7_246_1958;

export type ReviewRequestCronResult =
  | { skipped: true; reason: "lock_held" }
  | {
      skipped: false;
      created: number;
      email: { sent: number; failed: number };
      whatsapp: { sent: number; failed: number; skipped: number };
      firstReminderEmail: { sent: number; failed: number };
      firstReminderWhatsapp: { sent: number; failed: number; skipped: number };
      finalReminderEmail: { sent: number; failed: number };
    };

export async function runReviewRequestCron(): Promise<ReviewRequestCronResult> {
  const sql_ = getSql();
  const reserved = await sql_.reserve();
  try {
    const [{ locked }] = await reserved`select pg_try_advisory_lock(${CRON_LOCK_KEY}) as locked`;
    if (!locked) return { skipped: true, reason: "lock_held" };
    try {
      const db = getDb();
      const created = await createMissingRequests(db);
      const initial = await sendInitialRequests(db);
      const firstReminder = await sendFirstReminders(db);
      const finalReminder = await sendFinalReminders(db);
      return {
        skipped: false,
        created,
        email: { sent: initial.emailSent, failed: initial.emailFailed },
        whatsapp: { sent: initial.whatsappSent, failed: initial.whatsappFailed, skipped: initial.whatsappSkipped },
        firstReminderEmail: { sent: firstReminder.emailSent, failed: firstReminder.emailFailed },
        firstReminderWhatsapp: {
          sent: firstReminder.whatsappSent,
          failed: firstReminder.whatsappFailed,
          skipped: firstReminder.whatsappSkipped,
        },
        finalReminderEmail: { sent: finalReminder.emailSent, failed: finalReminder.emailFailed },
      };
    } finally {
      await reserved`select pg_advisory_unlock(${CRON_LOCK_KEY})`;
    }
  } finally {
    reserved.release();
  }
}

/* ────────────────────────── public token flow ───────────────────────── */

export type ResolvedReviewRequest =
  | { kind: "not_found" }
  | { kind: "revoked" }
  | { kind: "expired" }
  | { kind: "already_submitted" }
  | {
      kind: "ok";
      guestName: string;
      propertyId: string;
      propertyName: string;
      propertyPlace: string | null;
      heroImageUrl: string | null;
      propertyPagePath: string;
    };

export async function resolveReviewRequestByToken(token: string): Promise<ResolvedReviewRequest> {
  const db = getDb();
  const row = await db.query.reviewRequests.findFirst({
    where: eq(schema.reviewRequests.tokenHash, hashReviewToken(token)),
  });
  if (!row) return { kind: "not_found" };
  if (row.reviewId) return { kind: "already_submitted" };
  if (row.revokedAt) return { kind: "revoked" };
  if (row.expiresAt.getTime() < Date.now()) return { kind: "expired" };

  const ctx = await loadRequestContext(db, row.bookingId);
  if (!ctx) return { kind: "not_found" };
  return {
    kind: "ok",
    guestName: ctx.guest.fullName,
    propertyId: ctx.propertyId,
    propertyName: ctx.propertyName,
    propertyPlace: ctx.propertyPlace,
    heroImageUrl: ctx.heroImageUrl,
    propertyPagePath: ctx.propertyPagePath,
  };
}

export type TokenSubmitInput = {
  rating: number;
  title?: string;
  quote: string;
  categoryRatings?: CategoryRatings;
  photos?: string[];
  guestName?: string;
  country?: string;
  stayMonth?: string;
};

export type TokenSubmitResult = { ok: true; reviewId: string } | { ok: false; error: string };

/**
 * Atomic claim-then-write: the UPDATE ... WHERE review_id IS NULL below is
 * the single statement that decides who "wins" a race (e.g. a double-click,
 * or the cron's reminder firing the same instant a guest submits) — only
 * one caller can ever see 1 affected row. A temporary placeholder is
 * written as the claim (not the final id, which doesn't exist until
 * submitReview() below runs); if that write fails, the claim is released
 * so the guest isn't ever permanently locked out by a transient error.
 */
export async function submitReviewForToken(token: string, input: TokenSubmitInput): Promise<TokenSubmitResult> {
  const db = getDb();
  const row = await db.query.reviewRequests.findFirst({
    where: eq(schema.reviewRequests.tokenHash, hashReviewToken(token)),
  });
  if (!row) return { ok: false, error: "This review link is invalid." };
  if (row.reviewId) return { ok: false, error: "A review has already been submitted for this booking." };
  if (row.revokedAt) return { ok: false, error: "This review link has been revoked." };
  if (row.expiresAt.getTime() < Date.now()) return { ok: false, error: "This review link has expired." };

  const ctx = await loadRequestContext(db, row.bookingId);
  if (!ctx) return { ok: false, error: "This booking's listing could not be found." };

  const claimId = `pending:${Date.now()}:${Math.random().toString(36).slice(2, 10)}`;
  const claimed = await db
    .update(schema.reviewRequests)
    .set({ reviewId: claimId, updatedAt: new Date() })
    .where(and(eq(schema.reviewRequests.id, row.id), isNull(schema.reviewRequests.reviewId)))
    .returning({ id: schema.reviewRequests.id });
  if (claimed.length === 0) {
    return { ok: false, error: "A review has already been submitted for this booking." };
  }

  try {
    const review = await submitReview({
      villaSlug: ctx.propertyId,
      userId: ctx.guest.id,
      guestName: input.guestName?.trim() || ctx.guest.fullName,
      email: ctx.guest.email,
      country: input.country,
      stayMonth: input.stayMonth,
      rating: input.rating,
      title: input.title,
      quote: input.quote,
      categoryRatings: input.categoryRatings,
      photos: input.photos,
      bookingId: row.bookingId,
    });

    await db
      .update(schema.reviewRequests)
      .set({ reviewId: review.id, status: "submitted", updatedAt: new Date() })
      .where(eq(schema.reviewRequests.id, row.id));

    revalidatePath("/admin/reviews");
    return { ok: true, reviewId: review.id };
  } catch (err) {
    // Release the claim — a transient failure here must not permanently
    // lock the guest out of ever submitting for this booking.
    await db
      .update(schema.reviewRequests)
      .set({ reviewId: null, updatedAt: new Date() })
      .where(eq(schema.reviewRequests.id, row.id));
    throw err;
  }
}

/* ───────────────────────────── admin actions ────────────────────────── */

export async function getReviewRequestForBooking(bookingId: string) {
  const db = getDb();
  return db.query.reviewRequests.findFirst({ where: eq(schema.reviewRequests.bookingId, bookingId) });
}

export type ResendResult =
  | { ok: false; error: string }
  | {
      ok: true;
      emailSent: boolean;
      emailError?: string;
      whatsappSent: boolean;
      whatsappSkippedReason?: string;
      whatsappError?: string;
    };

/**
 * Admin "resend review link" — creates the row if none exists yet (so an
 * admin can send it the moment a booking checks out rather than waiting for
 * the normal delay), otherwise rotates to a fresh token + a fresh 30-day
 * expiry, then sends immediately on every eligible channel rather than
 * waiting for the next cron pass.
 */
export async function resendReviewRequestLink(bookingId: string, adminId: string | null): Promise<ResendResult> {
  const db = getDb();
  const booking = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, bookingId) });
  if (!booking || !booking.checkedOutAt) {
    return { ok: false, error: "This booking has not checked out yet." };
  }

  let row = await db.query.reviewRequests.findFirst({ where: eq(schema.reviewRequests.bookingId, bookingId) });
  if (row?.reviewId) return { ok: false, error: "A review has already been submitted for this booking." };

  const now = new Date();
  const token = generateReviewToken();
  const tokenHash = hashReviewToken(token);
  const tokenEncrypted = encryptReviewToken(token);
  const expiresAt = computeExpiresAt(now, getLinkValidityDays());

  if (row) {
    await db
      .update(schema.reviewRequests)
      .set({
        tokenHash,
        tokenEncrypted,
        expiresAt,
        revokedAt: null,
        revokedByAdminId: null,
        status: "active",
        regeneratedAt: now,
        regeneratedByAdminId: adminId,
        updatedAt: now,
      })
      .where(eq(schema.reviewRequests.id, row.id));
  } else {
    const [inserted] = await db
      .insert(schema.reviewRequests)
      .values({
        bookingId,
        tokenHash,
        tokenEncrypted,
        expiresAt,
        checkedOutAt: booking.checkedOutAt,
        regeneratedAt: now,
        regeneratedByAdminId: adminId,
      })
      .returning();
    row = inserted;
  }

  const ctx = await loadRequestContext(db, bookingId);
  if (!ctx) return { ok: false, error: "Guest or property details could not be loaded." };
  const reviewUrl = reviewLinkUrl(token);

  const emailResult = await notifyGuestOfReviewRequest({
    to: ctx.guest.email,
    guestName: ctx.guest.fullName,
    propertyName: ctx.propertyName,
    propertyPlace: ctx.propertyPlace,
    heroImageUrl: ctx.heroImageUrl,
    reviewUrl,
  });

  const eligibility = evaluateWhatsappEligibility(ctx.guest, isWhatsappCloudConfigured());
  const whatsappResult = eligibility.attempt
    ? await sendReviewWhatsAppTemplate({
        to: eligibility.to,
        templateName: getReviewRequestTemplateName(),
        bodyParams: [firstName(ctx.guest.fullName), ctx.propertyName, reviewUrl],
      })
    : null;

  const patch: Record<string, unknown> = { updatedAt: now };
  Object.assign(patch, emailOutcomePatch(emailResult, now));
  Object.assign(patch, whatsappOutcomePatch(eligibility, whatsappResult, now));
  await db.update(schema.reviewRequests).set(patch).where(eq(schema.reviewRequests.id, row.id));

  return {
    ok: true,
    emailSent: emailResult.ok,
    emailError: emailResult.ok ? undefined : emailResult.error,
    whatsappSent: whatsappResult?.ok ?? false,
    whatsappSkippedReason: eligibility.attempt ? undefined : eligibility.reason,
    whatsappError: whatsappResult && !whatsappResult.ok ? whatsappResult.error : undefined,
  };
}

export async function revokeReviewRequestLink(
  bookingId: string,
  adminId: string | null,
): Promise<{ ok: boolean; error?: string }> {
  const db = getDb();
  const row = await db.query.reviewRequests.findFirst({ where: eq(schema.reviewRequests.bookingId, bookingId) });
  if (!row) return { ok: false, error: "No review request exists yet for this booking." };
  if (row.reviewId) return { ok: false, error: "A review has already been submitted for this booking." };

  await db
    .update(schema.reviewRequests)
    .set({ revokedAt: new Date(), revokedByAdminId: adminId, status: "revoked", updatedAt: new Date() })
    .where(eq(schema.reviewRequests.id, row.id));

  return { ok: true };
}
