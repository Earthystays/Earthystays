-- Guest Review Automation — fixed-schedule reminders + auto-checkout
-- follow-up. Hand-authored for the same reason as 0004-0012 (see
-- 0005_admin_bookings_ui.sql's header) — this environment has no
-- interactive terminal for `drizzle-kit generate`.
--
-- Purely additive: one new NOT NULL column on review_requests
-- (checked_out_at) and three new nullable/defaulted columns for the final
-- reminder phase. review_requests had zero rows in both dev and production
-- at the time this was written, so the NOT NULL column needs no backfill —
-- if that's no longer true when this runs, backfill checked_out_at from
-- the corresponding bookings.checked_out_at before this ALTER, or make the
-- column nullable instead.

ALTER TABLE "review_requests" ADD COLUMN "final_email_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "review_requests" ADD COLUMN "final_email_attempt_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "review_requests" ADD COLUMN "final_email_last_error" text;--> statement-breakpoint
ALTER TABLE "review_requests" ADD COLUMN "checked_out_at" timestamp with time zone NOT NULL;
