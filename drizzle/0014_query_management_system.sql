-- Query & Marketing Management System — Milestone 1 (staff, communication
-- accounts, leads, lead activity timeline).
--
-- IMPORTANT: hand-authored, same reason and same caveat as 0004-0012 (see
-- 0005_admin_bookings_ui.sql's header for the full explanation, repeated in
-- 0012_review_requests.sql): drizzle/meta only has snapshot files up to
-- 0003_snapshot.json (0004-0013 were all hand-authored too, so none of them
-- ever produced a matching snapshot). Running `drizzle-kit generate` here
-- diffs today's schema.ts against that stale 0003 snapshot and re-prompts,
-- interactively, to resolve ambiguities from every migration since — this is
-- the same pre-existing repo issue, not something introduced here. Fixing it
-- (reconstructing 0004-0013 snapshots on a machine with a working terminal
-- and DATABASE_URL) remains out of scope for this milestone too.
--
-- Every change below is purely additive: four new enums, four new tables, one
-- new sequence. No existing column, table, or enum is altered or dropped.
-- Before trusting this file against a real database, the same
-- generate-and-diff check 0012's header describes applies here too.

CREATE TYPE "public"."lead_status" AS ENUM('NEW', 'IN_PROGRESS', 'PROPERTY_SHARED', 'PRICE_SHARED', 'FOLLOW_UP', 'BOOKED', 'LOST');--> statement-breakpoint
CREATE TYPE "public"."lead_channel" AS ENUM('whatsapp', 'instagram', 'website', 'phone_call', 'other');--> statement-breakpoint
CREATE TYPE "public"."communication_account_kind" AS ENUM('whatsapp', 'instagram');--> statement-breakpoint
CREATE TYPE "public"."lead_activity_type" AS ENUM('created', 'status_changed', 'assigned', 'note');--> statement-breakpoint

CREATE TABLE "staff" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "staff_is_active_idx" ON "staff" USING btree ("is_active");--> statement-breakpoint

CREATE TABLE "communication_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"kind" "communication_account_kind" NOT NULL,
	"display_identifier" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"responsible_staff_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "communication_accounts" ADD CONSTRAINT "communication_accounts_responsible_staff_id_staff_id_fk" FOREIGN KEY ("responsible_staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "communication_accounts_kind_idx" ON "communication_accounts" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "communication_accounts_is_active_idx" ON "communication_accounts" USING btree ("is_active");--> statement-breakpoint

CREATE SEQUENCE IF NOT EXISTS "lead_number_seq" START WITH 1 INCREMENT BY 1;--> statement-breakpoint

CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_number" text NOT NULL,
	"guest_name" text NOT NULL,
	"phone" text NOT NULL,
	"phone_normalized" text,
	"email" text,
	"channel" "lead_channel" NOT NULL,
	"communication_account_id" uuid,
	"check_in" date,
	"check_out" date,
	"adults_count" integer,
	"children_count" integer,
	"budget_per_night_paise" bigint,
	"preferred_location" text,
	"property_type" "property_type",
	"bedrooms" integer,
	"private_pool_required" boolean DEFAULT false NOT NULL,
	"pet_friendly" boolean DEFAULT false NOT NULL,
	"special_requirements" text,
	"status" "lead_status" DEFAULT 'NEW' NOT NULL,
	"assigned_staff_id" uuid,
	"internal_notes" text,
	"booking_id" uuid,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_communication_account_id_communication_accounts_id_fk" FOREIGN KEY ("communication_account_id") REFERENCES "public"."communication_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_assigned_staff_id_staff_id_fk" FOREIGN KEY ("assigned_staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "leads_lead_number_uq" ON "leads" USING btree ("lead_number");--> statement-breakpoint
CREATE INDEX "leads_phone_normalized_idx" ON "leads" USING btree ("phone_normalized");--> statement-breakpoint
CREATE INDEX "leads_status_idx" ON "leads" USING btree ("status");--> statement-breakpoint
CREATE INDEX "leads_assigned_staff_idx" ON "leads" USING btree ("assigned_staff_id");--> statement-breakpoint
CREATE INDEX "leads_channel_idx" ON "leads" USING btree ("channel");--> statement-breakpoint
CREATE INDEX "leads_communication_account_idx" ON "leads" USING btree ("communication_account_id");--> statement-breakpoint
CREATE INDEX "leads_check_in_idx" ON "leads" USING btree ("check_in");--> statement-breakpoint
CREATE INDEX "leads_created_at_idx" ON "leads" USING btree ("created_at");--> statement-breakpoint

CREATE TABLE "lead_activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"type" "lead_activity_type" NOT NULL,
	"from_status" "lead_status",
	"to_status" "lead_status",
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_activities_lead_id_idx" ON "lead_activities" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "lead_activities_created_at_idx" ON "lead_activities" USING btree ("created_at");
