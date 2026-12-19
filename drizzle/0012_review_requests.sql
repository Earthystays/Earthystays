-- Guest Review Automation (Phase 1) — post-checkout review-request tracking.
--
-- IMPORTANT: hand-authored, same reason and same caveat as 0004-0011 (see
-- 0005_admin_bookings_ui.sql's header for the full explanation): this
-- environment has no DATABASE_URL / interactive terminal, and running
-- `drizzle-kit generate` here hits the SAME pre-existing problem those files
-- already document — drizzle/meta only has snapshot files up to
-- 0003_snapshot.json (0004-0011 were all hand-authored too, so none of them
-- ever produced a matching snapshot), so drizzle-kit tries to diff today's
-- schema.ts against a snapshot that predates everything in 0004-0011 and
-- re-prompts, interactively, to resolve ambiguities from THOSE migrations
-- (e.g. "is bookings.adults_count created or renamed from
-- original_price_paise?") that were already answered correctly when 0004-0011
-- were written. This is a pre-existing repo issue, not something introduced
-- here — flagged separately to the user; fixing it (reconstructing
-- 0004-0011 snapshots on a machine with a working terminal, by running
-- `drizzle-kit generate`, confirming each prompt, then diffing the result
-- against these hand-written files) is out of scope for Phase 1.
--
-- Before trusting this file against a real database: on a machine with a
-- working DATABASE_URL and an interactive terminal, ideally run
-- `drizzle-kit generate` once the 0004-0011 snapshot gap above is fixed, and
-- diff its output against this file — if they match, prefer drizzle-kit's
-- version (with its matching snapshot). Otherwise this file is safe to
-- apply directly: every change is additive (one new enum, one new nullable/
-- defaulted column on `users`, one new table). No existing column is
-- altered or dropped, nothing is backfilled destructively.

CREATE TYPE "public"."review_request_status" AS ENUM('active', 'reminded', 'submitted', 'revoked');--> statement-breakpoint

ALTER TABLE "users" ADD COLUMN "whatsapp_opt_in" boolean DEFAULT false NOT NULL;--> statement-breakpoint

CREATE TABLE "review_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"token_encrypted" text NOT NULL,
	"status" "review_request_status" DEFAULT 'active' NOT NULL,
	"email_sent_at" timestamp with time zone,
	"email_attempt_count" integer DEFAULT 0 NOT NULL,
	"email_last_error" text,
	"whatsapp_sent_at" timestamp with time zone,
	"whatsapp_attempt_count" integer DEFAULT 0 NOT NULL,
	"whatsapp_last_error" text,
	"reminder_email_sent_at" timestamp with time zone,
	"reminder_email_attempt_count" integer DEFAULT 0 NOT NULL,
	"reminder_email_last_error" text,
	"reminder_whatsapp_sent_at" timestamp with time zone,
	"reminder_whatsapp_attempt_count" integer DEFAULT 0 NOT NULL,
	"reminder_whatsapp_last_error" text,
	"review_id" text,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by_admin_id" text,
	"regenerated_at" timestamp with time zone,
	"regenerated_by_admin_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "review_requests" ADD CONSTRAINT "review_requests_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_requests" ADD CONSTRAINT "review_requests_revoked_by_admin_id_users_id_fk" FOREIGN KEY ("revoked_by_admin_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_requests" ADD CONSTRAINT "review_requests_regenerated_by_admin_id_users_id_fk" FOREIGN KEY ("regenerated_by_admin_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "review_requests_booking_uq" ON "review_requests" USING btree ("booking_id");--> statement-breakpoint
CREATE UNIQUE INDEX "review_requests_token_hash_uq" ON "review_requests" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "review_requests_status_idx" ON "review_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "review_requests_expires_at_idx" ON "review_requests" USING btree ("expires_at");
