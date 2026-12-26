-- Milestone 2 — Enquiry Details & Staff Workflow.
--
-- Hand-authored for the same reason as 0004-0014 (see 0012_review_requests.sql's
-- header for the full explanation of the pre-existing drizzle/meta snapshot
-- gap). Every change below is additive: five new enum values on the existing
-- lead_activity_type enum, four new nullable columns + one index on the
-- existing lead_activities table, and one new table (lead_follow_ups). No
-- existing column, table, or enum value is altered or dropped.
--
-- Enum additions run as their own statements (never combined with a
-- statement that USES the new value) so there is no risk of Postgres's
-- "unsafe use of new value of enum type" restriction — nothing in this file
-- ever uses these new values itself; only application code does, afterward.

ALTER TYPE "public"."lead_activity_type" ADD VALUE 'incoming_message';--> statement-breakpoint
ALTER TYPE "public"."lead_activity_type" ADD VALUE 'outgoing_message';--> statement-breakpoint
ALTER TYPE "public"."lead_activity_type" ADD VALUE 'property_shared';--> statement-breakpoint
ALTER TYPE "public"."lead_activity_type" ADD VALUE 'price_shared';--> statement-breakpoint
ALTER TYPE "public"."lead_activity_type" ADD VALUE 'follow_up_logged';--> statement-breakpoint

ALTER TABLE "lead_activities" ADD COLUMN "channel" "lead_channel";--> statement-breakpoint
ALTER TABLE "lead_activities" ADD COLUMN "communication_account_id" uuid;--> statement-breakpoint
ALTER TABLE "lead_activities" ADD COLUMN "staff_id" uuid;--> statement-breakpoint
ALTER TABLE "lead_activities" ADD COLUMN "attachment_url" text;--> statement-breakpoint
ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_communication_account_id_communication_accounts_id_fk" FOREIGN KEY ("communication_account_id") REFERENCES "public"."communication_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_activities_staff_id_idx" ON "lead_activities" USING btree ("staff_id");--> statement-breakpoint

CREATE TABLE "lead_follow_ups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"due_at" date NOT NULL,
	"note" text,
	"assigned_staff_id" uuid,
	"is_completed" boolean DEFAULT false NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lead_follow_ups" ADD CONSTRAINT "lead_follow_ups_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_follow_ups" ADD CONSTRAINT "lead_follow_ups_assigned_staff_id_staff_id_fk" FOREIGN KEY ("assigned_staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_follow_ups_lead_id_idx" ON "lead_follow_ups" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "lead_follow_ups_due_at_idx" ON "lead_follow_ups" USING btree ("due_at");--> statement-breakpoint
CREATE INDEX "lead_follow_ups_is_completed_idx" ON "lead_follow_ups" USING btree ("is_completed");
