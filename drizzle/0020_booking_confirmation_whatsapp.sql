-- Tracks whether/when a booking's WhatsApp confirmation has gone out,
-- mirroring confirmation_email_sent_at's one-time-send guard (see
-- 0009_booking_confirmation_email_sent_at.sql). Additive only.
ALTER TABLE "bookings" ADD COLUMN "confirmation_whatsapp_sent_at" timestamp with time zone;
ALTER TABLE "bookings" ADD COLUMN "confirmation_whatsapp_last_error" text;
