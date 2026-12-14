-- Property code is now the join key between this app and the separate
-- Availability & Pricing Desk's own (already-unique) property code, so it
-- must be unique here too — otherwise one code could ambiguously point at
-- more than one site listing. NULLs (no code assigned yet) don't conflict
-- with each other under a Postgres unique index, so this is safe to add
-- even though most properties have no code yet.
DROP INDEX IF EXISTS "properties_code_idx";
CREATE UNIQUE INDEX "properties_code_idx" ON "properties" USING btree ("code");
