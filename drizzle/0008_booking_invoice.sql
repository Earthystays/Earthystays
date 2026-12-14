-- One PDF invoice per booking, generated once and reused on resend. Nullable
-- for bookings created before this feature existed (no retroactive backfill).
ALTER TABLE "bookings" ADD COLUMN "invoice_number" text;
ALTER TABLE "bookings" ADD COLUMN "invoice_pdf_url" text;
ALTER TABLE "bookings" ADD COLUMN "invoice_generated_at" timestamp with time zone;
CREATE UNIQUE INDEX "bookings_invoice_number_uq" ON "bookings" ("invoice_number");
