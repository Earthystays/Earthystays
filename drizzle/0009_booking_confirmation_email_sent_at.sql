-- Tracks whether/when a booking's confirmation email has gone out, so the
-- automatic on-confirm send never fires twice for the same booking.
ALTER TABLE "bookings" ADD COLUMN "confirmation_email_sent_at" timestamp with time zone;
