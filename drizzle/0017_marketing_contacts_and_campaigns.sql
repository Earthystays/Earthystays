-- Milestone 4 — Marketing Contacts & Broadcast Manager.
--
-- Hand-authored for the same reason as 0004-0016 (see 0012_review_requests.sql's
-- header). Every change below is additive: three new enums, four new tables.
-- No existing column, table, or enum value is altered or dropped.

CREATE TYPE "public"."contact_status" AS ENUM('active', 'suppressed');--> statement-breakpoint
CREATE TYPE "public"."consent_event_type" AS ENUM('opted_in', 'opted_out');--> statement-breakpoint
CREATE TYPE "public"."campaign_status" AS ENUM('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'COMPLETED', 'ARCHIVED');--> statement-breakpoint

CREATE TABLE "marketing_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone_normalized" text NOT NULL,
	"name" text,
	"email" text,
	"first_seen_source" "lead_channel",
	"is_opted_in" boolean DEFAULT false NOT NULL,
	"consent_source" text,
	"consent_at" timestamp with time zone,
	"opt_out_at" timestamp with time zone,
	"status" "contact_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "marketing_contacts_phone_normalized_uq" ON "marketing_contacts" USING btree ("phone_normalized");--> statement-breakpoint
CREATE INDEX "marketing_contacts_is_opted_in_idx" ON "marketing_contacts" USING btree ("is_opted_in");--> statement-breakpoint
CREATE INDEX "marketing_contacts_status_idx" ON "marketing_contacts" USING btree ("status");--> statement-breakpoint

CREATE TABLE "marketing_consent_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_id" uuid NOT NULL,
	"type" "consent_event_type" NOT NULL,
	"source" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "marketing_consent_events" ADD CONSTRAINT "marketing_consent_events_contact_id_marketing_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."marketing_contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "marketing_consent_events_contact_id_idx" ON "marketing_consent_events" USING btree ("contact_id");--> statement-breakpoint

CREATE TABLE "campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"objective" text,
	"channel" "communication_account_kind" NOT NULL,
	"sending_account_id" uuid,
	"audience_segment_key" text NOT NULL,
	"custom_filter_json" jsonb,
	"message" text NOT NULL,
	"image_url" text,
	"cta_text" text,
	"cta_url" text,
	"scheduled_date" date,
	"internal_notes" text,
	"status" "campaign_status" DEFAULT 'DRAFT' NOT NULL,
	"created_by_staff_id" uuid,
	"approved_by_staff_id" uuid,
	"approved_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"manual_responses_count" integer,
	"manual_bookings_count" integer,
	"manual_revenue_paise" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_sending_account_id_communication_accounts_id_fk" FOREIGN KEY ("sending_account_id") REFERENCES "public"."communication_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_created_by_staff_id_staff_id_fk" FOREIGN KEY ("created_by_staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_approved_by_staff_id_staff_id_fk" FOREIGN KEY ("approved_by_staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaigns_status_idx" ON "campaigns" USING btree ("status");--> statement-breakpoint
CREATE INDEX "campaigns_channel_idx" ON "campaigns" USING btree ("channel");--> statement-breakpoint

CREATE TABLE "campaign_recipients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"contact_id" uuid,
	"phone_normalized" text NOT NULL,
	"name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campaign_recipients" ADD CONSTRAINT "campaign_recipients_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_recipients" ADD CONSTRAINT "campaign_recipients_contact_id_marketing_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."marketing_contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_recipients_campaign_id_idx" ON "campaign_recipients" USING btree ("campaign_id");
