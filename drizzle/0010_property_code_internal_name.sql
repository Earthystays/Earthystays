-- Admin/host-only property metadata: a short lookup code (searchable in the
-- Admin Bookings property picker) and an internal name never shown on any
-- public/guest-facing surface.
ALTER TABLE "properties" ADD COLUMN "code" text;
ALTER TABLE "properties" ADD COLUMN "internal_name" text;
CREATE INDEX "properties_code_idx" ON "properties" USING btree ("code");
