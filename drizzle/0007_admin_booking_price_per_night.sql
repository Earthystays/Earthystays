-- Admin Bookings UI: per-night pricing. Nullable — historical bookings only
-- ever stored a lump-sum accommodation total, never a nightly rate, so there
-- is nothing to backfill. GST reuses the existing gst_rate_bps/tax_snapshot
-- columns (previously always zero for admin bookings) rather than adding new
-- GST-specific columns.
ALTER TABLE "bookings" ADD COLUMN "price_per_night_paise" bigint;
