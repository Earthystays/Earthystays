/**
 * properties — the villa/apartment/hotel/hostel listing (existing Villa data).
 *
 * Phase 1B.5 Phase B. Source of truth for legacy fields is data/villas.json
 * and src/lib/types.ts. Legacy villas have NO `id` and NO `hostId` — they are
 * keyed by `slug` and carry no host relationship, i.e. they are effectively
 * Earthy-owned inventory. We therefore:
 *   • use the existing `slug` as the primary key (text, preserved 1:1);
 *   • keep `host_id` nullable (null legacy rows are flagged for review and can
 *     later be assigned to the internal Earthy entity);
 *   • store the full original record in `raw` (jsonb) so nothing is lost and the
 *     migration is reversible.
 *
 * Financial booking logic is NOT implemented here (Phase C+).
 */
import { bigint, boolean, index, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createdAt, updatedAt } from "./_shared";
import { cancellationPolicy, listingStatus, propertyType } from "./enums";
import { users } from "./users";

export const properties = pgTable(
  "properties",
  {
    /** Preserved from JSON — the existing villa `slug` (e.g. "oceanview-villa-candolim-beach"). */
    slug: text("slug").primaryKey(),

    /** Nullable: legacy villas have no host. Null = Earthy-owned / needs review. */
    hostId: text("host_id").references(() => users.id),

    name: text("name").notNull(),
    type: propertyType("type").notNull().default("villa"),

    /** List price per night in integer paise (GST-EXCLUSIVE, per business rules). */
    baseNightlyPricePaise: bigint("base_nightly_price_paise", { mode: "number" }),
    currency: text("currency").notNull().default("INR"),

    /** From villa.cancellationPolicy.preset. Null when the legacy record had none. */
    cancellationPolicy: cancellationPolicy("cancellation_policy"),

    destinationSlug: text("destination_slug"),
    city: text("city"),
    state: text("state"),

    /** Legacy Postgres status — NOT read by Phase 1 booking-eligibility logic.
     *  Left in place, unused, rather than dropped (see is_bookable below). */
    status: listingStatus("status").notNull().default("active"),

    /**
     * Phase 1. The ONLY admin-controlled half of booking eligibility.
     * "Live on website" is deliberately NOT a column here — it is computed
     * live from the existing legacy JSON approval logic (villas.ts isPublic())
     * every time eligibility is evaluated, so there is exactly one source of
     * truth for website visibility. This column, plus that live check, plus a
     * per-request date-availability check, together decide bookability —
     * see src/lib/booking/eligibility.ts.
     */
    isBookable: boolean("is_bookable").notNull().default(false),

    /**
     * Short admin-assigned identifier (e.g. "ES-GA-123"), stored uppercased —
     * searchable in the Admin Bookings property picker, and the join key
     * against the separate Availability & Pricing Desk app's own (also
     * unique) property code, so the two systems can be linked by code
     * instead of relying solely on name/Airbnb-room-id matching (see
     * src/lib/availability-site-match.ts). Unique when set; many rows may
     * still be null (no code assigned yet). Never shown on the public
     * website.
     */
    code: text("code"),

    /**
     * Admin/host-only label. Never rendered on any public/guest-facing
     * surface — only in admin tooling and the host's own dashboard. Lets the
     * team keep an internal name stable even if the public listing `name`
     * changes (or, per the plan to drop property names from the public site
     * entirely, becomes the only name staff and hosts ever see).
     */
    internalName: text("internal_name"),

    /** Full original JSON record — lossless, for fidelity and reversibility. */
    raw: jsonb("raw").notNull(),

    /** Provenance: which JSON file and when it was imported. */
    sourceFile: text("source_file").notNull().default("villas.json"),
    importedAt: timestamp("imported_at", { withTimezone: true }),

    createdAt,
    updatedAt,
  },
  (t) => [
    index("properties_host_idx").on(t.hostId),
    index("properties_type_idx").on(t.type),
    index("properties_status_idx").on(t.status),
    index("properties_destination_idx").on(t.destinationSlug),
    uniqueIndex("properties_code_idx").on(t.code),
    index("properties_bookable_idx").on(t.isBookable),
  ],
);

export type PropertyRow = typeof properties.$inferSelect;
export type NewPropertyRow = typeof properties.$inferInsert;
