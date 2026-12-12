-- Admin Bookings UI — manual/offline booking aggregator (Create Booking form,
-- Tentative/Confirmed/etc. status vocabulary, flat accommodation/discount/
-- charges pricing with no GST shown, multi-row manual payment receipts).
--
-- IMPORTANT: hand-authored, same reason and same caveat as 0004 (no shell/DB
-- access to run `drizzle-kit generate` when this was written, and running it
-- now hits a pre-existing, unrelated problem: 0004 was ALSO hand-authored
-- without ever producing a drizzle/meta/0004_snapshot.json or a _journal.json
-- entry, so drizzle-kit's last known snapshot is still 0003 — meaning
-- `drizzle-kit generate` tries to diff today's schema.ts against a snapshot
-- that predates 0004's renames (original_price_paise -> guest_price_paise,
-- etc.), and prompts interactively to resolve those as renames vs
-- drop+create, which an unattended shell can't answer). Before trusting this
-- file in a real environment:
--   1. On a machine with a working DATABASE_URL AND an interactive terminal,
--      run `npm run db:generate`, answering any rename prompts by confirming
--      the 0004 renames are renames (not drop+create) and everything added
--      in 0005 (new columns/enum values/table) is a genuine addition.
--   2. That should produce 0004_snapshot.json, 0005_snapshot.json, and a
--      matching _journal.json — diff drizzle-kit's generated SQL against
--      0004 and this file. If they match, keep drizzle-kit's version (with
--      its snapshots) and discard these hand-written ones.
--   3. Only if drizzle-kit truly cannot be run should this file be applied
--      directly.
--
-- Nothing here is destructive: every change is additive (new enum values,
-- new nullable/defaulted columns, two new enums, one new table). No existing
-- column is altered or dropped. `final_booking_amount_paise` is added
-- nullable, backfilled from the existing guest_total_paise column (the
-- closest pre-existing equivalent), then set NOT NULL — safe whether the
-- table has zero rows (the expected case; this schema has never been
-- deployed) or a handful of integration-test rows.

ALTER TYPE "public"."booking_status" ADD VALUE 'TENTATIVE';--> statement-breakpoint
ALTER TYPE "public"."booking_status" ADD VALUE 'CHECKED_OUT';--> statement-breakpoint
ALTER TYPE "public"."booking_status" ADD VALUE 'NO_SHOW';--> statement-breakpoint
ALTER TYPE "public"."payment_status" ADD VALUE 'PARTIALLY_PAID';--> statement-breakpoint

CREATE TYPE "public"."booking_source" AS ENUM('direct', 'whatsapp', 'instagram', 'phone_call', 'referral', 'repeat_guest', 'airbnb', 'booking_com', 'other');--> statement-breakpoint
CREATE TYPE "public"."booking_payment_method" AS ENUM('upi', 'bank_transfer', 'cash', 'payment_gateway', 'other');--> statement-breakpoint

ALTER TABLE "users" ADD COLUMN "whatsapp" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "state" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "country" text;--> statement-breakpoint

ALTER TABLE "bookings" ADD COLUMN "discount_paise" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "additional_charges_paise" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "security_deposit_paise" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Nullable: not every booking-creation path populates it (the dormant
-- ./service.ts gateway flow doesn't), so it's never made NOT NULL. Backfilled
-- here purely so any pre-existing rows have a sensible value.
ALTER TABLE "bookings" ADD COLUMN "final_booking_amount_paise" bigint;--> statement-breakpoint
UPDATE "bookings" SET "final_booking_amount_paise" = "guest_total_paise" WHERE "final_booking_amount_paise" IS NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "booking_source" "booking_source";--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "internal_notes" text;--> statement-breakpoint

CREATE TABLE "booking_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"amount_paise" bigint NOT NULL,
	"paid_at" timestamp with time zone NOT NULL,
	"method" "booking_payment_method" NOT NULL,
	"reference_id" text,
	"notes" text,
	"recorded_by_admin_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "booking_payments" ADD CONSTRAINT "booking_payments_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_payments" ADD CONSTRAINT "booking_payments_recorded_by_admin_id_users_id_fk" FOREIGN KEY ("recorded_by_admin_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "booking_payments_booking_idx" ON "booking_payments" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "booking_payments_paid_at_idx" ON "booking_payments" USING btree ("paid_at");
