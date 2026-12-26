-- Milestone 5 — Website Integration & Reporting.
--
-- Hand-authored for the same reason as 0004-0017 (see 0012_review_requests.sql's
-- header). Additive only: one new nullable-default column. No existing
-- column, table, or enum value is altered or dropped.

ALTER TABLE "staff" ADD COLUMN "is_default_for_website_leads" boolean DEFAULT false NOT NULL;
