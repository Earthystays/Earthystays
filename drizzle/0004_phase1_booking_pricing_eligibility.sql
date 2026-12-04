-- Phase 1 — admin booking creation, property eligibility, Host Net Rate +
-- Earthy Markup pricing, inventory-hold lifecycle audit trail.
--
-- IMPORTANT: this file is hand-authored (no shell/DB access was available to
-- run `drizzle-kit generate` when it was written). Before applying it:
--   1. Run `npm run db:generate` against the updated src/db/schema/*.ts files
--      on a machine with a working DATABASE_URL — this should produce an
--      equivalent diff and, critically, the matching drizzle/meta/0004_*
--      snapshot files that this hand-written SQL does NOT include.
--   2. Diff drizzle-kit's generated SQL against this file. If they match,
--      keep drizzle-kit's version (with its snapshot) and discard this one.
--   3. Only if drizzle-kit truly cannot be run should this file be applied
--      directly — and even then, hand-write a matching 0004_snapshot.json
--      first so `db:generate` doesn't re-propose the same diff next time.
--
-- Nothing in this migration is destructive: every ALTER is additive or
-- widens a constraint (NOT NULL -> nullable); the two renames are pure
-- renames with no data-loss risk since these columns have no production
-- rows yet (this schema has never been deployed).

CREATE TYPE "public"."pricing_entry_mode" AS ENUM('host_net_plus_markup', 'direct_price', 'commission');--> statement-breakpoint

ALTER TABLE "properties" ADD COLUMN "is_bookable" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "properties_bookable_idx" ON "properties" USING btree ("is_bookable");--> statement-breakpoint

ALTER TABLE "users" ADD COLUMN "phone_normalized" text;--> statement-breakpoint
CREATE UNIQUE INDEX "users_phone_normalized_uq" ON "users" USING btree ("phone_normalized") WHERE "phone_normalized" IS NOT NULL;--> statement-breakpoint

ALTER TABLE "bookings" RENAME COLUMN "original_price_paise" TO "guest_price_paise";--> statement-breakpoint
ALTER TABLE "bookings" RENAME COLUMN "expected_guest_total_paise" TO "guest_total_paise";--> statement-breakpoint

ALTER TABLE "bookings" ADD COLUMN "pricing_entry_mode" "pricing_entry_mode" DEFAULT 'host_net_plus_markup' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "host_net_rate_paise" bigint;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "earthy_markup_paise" bigint;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "created_by_admin_id" text;--> statement-breakpoint

ALTER TABLE "bookings" ALTER COLUMN "commission_bps" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ALTER COLUMN "commission_snapshot" DROP NOT NULL;--> statement-breakpoint

ALTER TABLE "bookings" ADD CONSTRAINT "bookings_created_by_admin_id_users_id_fk" FOREIGN KEY ("created_by_admin_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint

CREATE TABLE "hold_extensions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"inventory_hold_id" uuid NOT NULL,
	"previous_expires_at" timestamp with time zone NOT NULL,
	"new_expires_at" timestamp with time zone NOT NULL,
	"extended_by_admin_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hold_extensions" ADD CONSTRAINT "hold_extensions_inventory_hold_id_inventory_holds_id_fk" FOREIGN KEY ("inventory_hold_id") REFERENCES "public"."inventory_holds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hold_extensions" ADD CONSTRAINT "hold_extensions_extended_by_admin_id_users_id_fk" FOREIGN KEY ("extended_by_admin_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hold_extensions_hold_idx" ON "hold_extensions" USING btree ("inventory_hold_id");--> statement-breakpoint
CREATE INDEX "hold_extensions_admin_idx" ON "hold_extensions" USING btree ("extended_by_admin_id");
