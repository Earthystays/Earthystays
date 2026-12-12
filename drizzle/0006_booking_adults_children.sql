-- Admin Bookings UI — split guests_count into adults_count/children_count.
--
-- Hand-authored, same reason/caveat as 0004 and 0005 (see those files for the
-- full explanation of why drizzle-kit generate can't be run unattended in
-- this environment). Purely additive: two new nullable integer columns, no
-- existing column touched. Nothing is backfilled — pre-existing rows (if
-- any) simply have NULL for both; the application layer treats that as
-- "guests_count, all adults" rather than guessing a split that was never
-- recorded.

ALTER TABLE "bookings" ADD COLUMN "adults_count" integer;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "children_count" integer;
