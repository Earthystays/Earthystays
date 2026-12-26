-- Milestone 3 — Property Matching & AI Assistance.
--
-- Hand-authored for the same reason as 0004-0015 (see 0012_review_requests.sql's
-- header). Every change below is additive: three new enums, two new tables.
-- No existing column, table, or enum value is altered or dropped.

CREATE TYPE "public"."ai_draft_status" AS ENUM('DRAFT', 'APPROVED', 'COPIED', 'SENT_MANUALLY', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."ai_prompt_template" AS ENUM('draft_reply', 'identify_missing_info', 'handle_price_objection', 'handle_location_objection', 'pet_friendly_reply', 'explain_booking_terms', 'suggest_next_action', 'draft_follow_up');--> statement-breakpoint
CREATE TYPE "public"."quick_reply_category" AS ENUM('greetings', 'property_sharing', 'price_sharing', 'follow_up', 'booking_confirmation', 'payment', 'cancellation', 'pet_policy', 'beachfront', 'minimum_nights', 'availability', 'gst', 'general');--> statement-breakpoint

CREATE TABLE "ai_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"template" "ai_prompt_template" NOT NULL,
	"prompt_text" text NOT NULL,
	"draft_text" text,
	"edited_text" text,
	"status" "ai_draft_status" DEFAULT 'DRAFT' NOT NULL,
	"created_by_staff_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_drafts" ADD CONSTRAINT "ai_drafts_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_drafts" ADD CONSTRAINT "ai_drafts_created_by_staff_id_staff_id_fk" FOREIGN KEY ("created_by_staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_drafts_lead_id_idx" ON "ai_drafts" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "ai_drafts_status_idx" ON "ai_drafts" USING btree ("status");--> statement-breakpoint

CREATE TABLE "saved_replies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" "quick_reply_category" NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "saved_replies_category_idx" ON "saved_replies" USING btree ("category");
