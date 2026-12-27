-- WhatsApp Integration pilot — inbound webhook support.
--
-- Hand-authored for the same reason as 0004-0018 (see 0012_review_requests.sql's
-- header). Additive only: two new nullable/defaulted columns on
-- communication_accounts, one new table. No existing column, table, or enum
-- value is altered or dropped.

ALTER TABLE "communication_accounts" ADD COLUMN "cloud_api_phone_number_id" text;--> statement-breakpoint
ALTER TABLE "communication_accounts" ADD COLUMN "cloud_api_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint

CREATE TABLE "whatsapp_webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"meta_message_id" text NOT NULL,
	"communication_account_id" uuid,
	"from_phone" text NOT NULL,
	"raw_payload" jsonb NOT NULL,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "whatsapp_webhook_events" ADD CONSTRAINT "whatsapp_webhook_events_communication_account_id_communication_accounts_id_fk" FOREIGN KEY ("communication_account_id") REFERENCES "public"."communication_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "whatsapp_webhook_events_meta_message_id_uq" ON "whatsapp_webhook_events" USING btree ("meta_message_id");--> statement-breakpoint
CREATE INDEX "whatsapp_webhook_events_communication_account_idx" ON "whatsapp_webhook_events" USING btree ("communication_account_id");
