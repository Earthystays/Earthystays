/**
 * users — the root identity table (guest / host / admin / internal entity).
 *
 * Phase 1B.5 foundation. This EXTENDS the existing user concept; it does not
 * replace the surrounding auth/session logic yet. The primary key is `text`
 * (not uuid) so existing JSON ids such as "usr_testhost_001" migrate 1:1 in
 * Phase B without rewriting every downstream reference.
 *
 * Financial sub-records (PaymentAccount, KYC, BankAccount) hang off this table
 * in later phases. The internal Earthy entity for owned inventory is just a
 * row here with role = "internal" / is_internal = true.
 */
import { sql } from "drizzle-orm";
import { boolean, index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { createdAt, updatedAt } from "./_shared";
import { userRole, userStatus } from "./enums";

export const users = pgTable(
  "users",
  {
    /** Preserved from JSON, e.g. "usr_testhost_001". */
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    phone: text("phone"),
    /**
     * Phase 1. Digits-only, country-code-normalized form of `phone` (see
     * src/lib/booking/guest-matching.ts normalizePhone()), maintained
     * app-side on every write. This — not raw `phone` or `email` — is the
     * primary guest-deduplication key for admin-created bookings; email
     * remains a secondary/search-only identifier. Null whenever `phone` is
     * null or unparseable.
     */
    phoneNormalized: text("phone_normalized"),
    fullName: text("full_name").notNull(),

    role: userRole("role").notNull().default("guest"),
    isHost: boolean("is_host").notNull().default(false),
    isAdmin: boolean("is_admin").notNull().default(false),
    /** true = the Earthy internal entity backing owned inventory. */
    isInternal: boolean("is_internal").notNull().default(false),

    status: userStatus("status").notNull().default("active"),

    /** Admin Bookings UI — guest profile fields (all optional). */
    whatsapp: text("whatsapp"),
    address: text("address"),
    city: text("city"),
    state: text("state"),
    country: text("country"),

    /**
     * Review-request automation (Phase 1). Explicit, admin-recorded consent
     * to receive WhatsApp messages — defaults to false (opt-out) since there
     * is no guest-facing consent-collection flow yet; WhatsApp sends for
     * this guest are skipped entirely until an admin sets this true. Email
     * never depends on this flag. See src/lib/reviews/request-service.ts.
     */
    whatsappOptIn: boolean("whatsapp_opt_in").notNull().default(false),

    /** Existing password hash from the JSON store (auth is untouched here). */
    passwordHash: text("password_hash"),

    createdAt,
    updatedAt,
  },
  (t) => [
    // Case-insensitive uniqueness is handled at the app layer for now (emails
    // are already lowercased on write); a citext migration can follow later.
    index("users_email_idx").on(t.email),
    index("users_role_idx").on(t.role),
    index("users_is_host_idx").on(t.isHost),
    // Phase 1 guest dedupe: one user per normalized phone (nulls excluded —
    // host/admin/internal rows may have no phone, or two may share none).
    uniqueIndex("users_phone_normalized_uq")
      .on(t.phoneNormalized)
      .where(sql`${t.phoneNormalized} IS NOT NULL`),
  ],
);

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
