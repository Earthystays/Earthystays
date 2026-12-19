/**
 * review_requests — tracks the automated post-checkout review-request
 * lifecycle for a booking. Phase 1 (Guest Review Automation).
 *
 * Deliberately NOT a review itself — the guest-facing review content stays
 * exactly where it already lived (the JSON `StoredReview` store, see
 * src/lib/data/reviews.ts). This table only tracks the REQUEST: one row per
 * booking, holding a hashed secure token, per-channel delivery state, and
 * the eventual link to the review once submitted. Kept in Postgres (unlike
 * the reviews themselves) because this state needs row-level idempotency
 * (unique booking_id / token_hash) and time-window queries against
 * `bookings`, which already lives here.
 *
 * Security: `token_hash` is the SHA-256 hex digest of the random token
 * mailed/WhatsApp'd to the guest — used for the fast, one-way lookup when a
 * guest opens their link. `token_encrypted` is a SEPARATE, reversible
 * AES-256-GCM encryption of that same raw token (key derived from
 * SESSION_SECRET, never stored) — it exists only so a later retry/reminder/
 * admin-resend can re-send the EXACT SAME link rather than rotating it
 * (rotating would silently break a copy already delivered on a channel that
 * already succeeded). The raw token itself is never stored in plaintext.
 * The booking id is never exposed in the guest-facing URL; the token is the
 * only thing the link carries (see src/lib/reviews/request-tokens.ts).
 *
 * Retry model: each channel (email / WhatsApp) × each phase (initial /
 * first reminder / final reminder) has its own `*_sent_at` +
 * `*_attempt_count` + `*_last_error` trio. A channel is only retried while
 * `*_sent_at IS NULL` and `*_attempt_count < MAX_SEND_ATTEMPTS` (see
 * request-service.ts) — once it succeeds it is never re-sent, and once
 * `review_id` is set (guest submitted) nothing is ever sent again on any
 * channel. At most 3 emails ever go out per booking: initial (~2-3h),
 * first reminder (48h), final reminder (5 days) — all three timed off the
 * same fixed `checked_out_at` snapshot below, not off when a prior email
 * happened to actually succeed, so a slow/failed earlier send never shifts
 * the later schedule. The final reminder is email-only for now (no
 * `final_whatsapp_*` columns) — add them the same way the other two phases
 * already have both channels, if/when WhatsApp is wired up for it too.
 */
import { index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, updatedAt, uuidDefault } from "./_shared";
import { reviewRequestStatus } from "./enums";
import { bookings } from "./bookings";
import { users } from "./users";

export const reviewRequests = pgTable(
  "review_requests",
  {
    id: uuid("id").primaryKey().default(uuidDefault),

    /** One request per booking — enforced at the DB level, not just in app code. */
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id),

    /** SHA-256 hex of the raw token. Unique so a lookup is a simple equality scan. */
    tokenHash: text("token_hash").notNull(),
    /** Reversible AES-256-GCM encryption of the same raw token — internal
     *  use only (resend/retry), never sent anywhere. See the module comment above. */
    tokenEncrypted: text("token_encrypted").notNull(),

    status: reviewRequestStatus("status").notNull().default("active"),

    /* ── Initial request (sent ~2h+ after checkout) ──────────────────── */
    emailSentAt: timestamp("email_sent_at", { withTimezone: true }),
    emailAttemptCount: integer("email_attempt_count").notNull().default(0),
    emailLastError: text("email_last_error"),

    /** Also holds a non-error SKIP reason (e.g. "no consent on file") when
     *  the channel was deliberately not attempted — distinguished from a
     *  real failure by whatsapp_attempt_count staying 0 in that case. */
    whatsappSentAt: timestamp("whatsapp_sent_at", { withTimezone: true }),
    whatsappAttemptCount: integer("whatsapp_attempt_count").notNull().default(0),
    whatsappLastError: text("whatsapp_last_error"),

    /* ── 48h reminder (only if review_id is still null) ──────────────── */
    reminderEmailSentAt: timestamp("reminder_email_sent_at", { withTimezone: true }),
    reminderEmailAttemptCount: integer("reminder_email_attempt_count").notNull().default(0),
    reminderEmailLastError: text("reminder_email_last_error"),

    reminderWhatsappSentAt: timestamp("reminder_whatsapp_sent_at", { withTimezone: true }),
    reminderWhatsappAttemptCount: integer("reminder_whatsapp_attempt_count").notNull().default(0),
    reminderWhatsappLastError: text("reminder_whatsapp_last_error"),

    /* ── Final reminder (5 days after checkout) — email only ─────────── */
    finalEmailSentAt: timestamp("final_email_sent_at", { withTimezone: true }),
    finalEmailAttemptCount: integer("final_email_attempt_count").notNull().default(0),
    finalEmailLastError: text("final_email_last_error"),

    /** Snapshot of bookings.checked_out_at at row-creation time — the one
     *  fixed anchor every phase's due-time is computed from. Denormalized
     *  (rather than joining bookings on every cron pass) since it's
     *  immutable once a booking has actually checked out. */
    checkedOutAt: timestamp("checked_out_at", { withTimezone: true }).notNull(),

    /** Set once the guest submits — links to StoredReview.id in the JSON
     *  store. Its presence is the single source of truth that stops every
     *  further send (initial retries AND reminders, both channels). */
    reviewId: text("review_id"),

    /** Checkout + REVIEW_LINK_VALIDITY_DAYS at creation; admin "regenerate"
     *  extends this to now + REVIEW_LINK_VALIDITY_DAYS. */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),

    /** Admin-revoked — the public page treats the token as invalid, and the
     *  cron never sends for this row again, independent of expiresAt. */
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedByAdminId: text("revoked_by_admin_id").references(() => users.id),

    regeneratedAt: timestamp("regenerated_at", { withTimezone: true }),
    regeneratedByAdminId: text("regenerated_by_admin_id").references(() => users.id),

    createdAt,
    updatedAt,
  },
  (t) => [
    uniqueIndex("review_requests_booking_uq").on(t.bookingId),
    uniqueIndex("review_requests_token_hash_uq").on(t.tokenHash),
    index("review_requests_status_idx").on(t.status),
    index("review_requests_expires_at_idx").on(t.expiresAt),
  ],
);

export type ReviewRequestRow = typeof reviewRequests.$inferSelect;
export type NewReviewRequestRow = typeof reviewRequests.$inferInsert;
