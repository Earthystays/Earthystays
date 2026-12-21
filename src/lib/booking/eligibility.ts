/**
 * Property eligibility for admin booking creation. Phase 1.
 *
 *   ELIGIBLE FOR BOOKING = is_live_on_website AND is_bookable AND dates-available
 *
 * "Live on website" is deliberately NOT stored anywhere in Postgres — it is
 * computed here by calling the SAME function the public website already uses
 * to decide visibility (getVillaBySlug, which filters through legacy
 * villas.ts's isPublic() check). There is exactly one source of truth for
 * website visibility; this module never duplicates that logic.
 *
 * "Bookable" is the one independent, admin-controlled flag
 * (properties.is_bookable in Postgres).
 *
 * Date availability is checked separately, per property, once dates are
 * chosen — see isDateRangeAvailable() below. It intentionally reads BOTH the
 * legacy blocked-dates.json (manual/iCal-driven blocks) and the new
 * inventory_holds table (booking-driven blocks) during the JSON/Postgres
 * coexistence period.
 */
import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "../../db/client";
import * as schema from "../../db/schema";
import { getVillaBySlug, getVillas } from "../data/villas";
import type { Villa } from "../types";
import { getBlockedDates } from "../data/blocked-dates";
import { parseDay, rangesOverlap, stayRange } from "./overlap";

export function isLiveOnWebsite(slug: string): boolean {
  // Reuses the exact function every public page already calls — never a
  // second, parallel visibility check.
  return getVillaBySlug(slug) !== undefined;
}

/**
 * The admin-controlled half of eligibility (villa edit page's "Bookable in
 * Admin Bookings" toggle). Updates ONLY properties.is_bookable — never the
 * legacy data/villas.json store, never anything else on the row. Throws if
 * no properties row exists for this slug (never silently inserts one; a
 * legacy villa that hasn't been through the data import has no properties
 * row yet, and this is not the place to create one).
 */
export async function setPropertyBookable(
  db: Database,
  slug: string,
  isBookable: boolean,
): Promise<void> {
  const [updated] = await db
    .update(schema.properties)
    .set({ isBookable, updatedAt: new Date() })
    .where(eq(schema.properties.slug, slug))
    .returning({ slug: schema.properties.slug });
  if (!updated) {
    throw new Error(
      `No properties row for slug "${slug}" — this villa hasn't been through the data import yet.`,
    );
  }
}

export type BookableProperty = {
  slug: string;
  name: string;
  city: string | null;
  state: string | null;
  bedrooms: number | null;
  type: string;
  hostId: string | null;
  /** Short admin-assigned identifier (e.g. "OV-01"); null if never set. */
  code: string | null;
  /** Admin/host-only label; null if never set. Never shown to guests. */
  internalName: string | null;
};

/** Postgres unique-violation SQLSTATE — same dual check (raw driver error vs
 *  this drizzle-orm version's DrizzleQueryError wrapper) as isExclusionViolation
 *  in admin-service.ts; see that comment for why both are checked. */
const UNIQUE_VIOLATION = "23505";
function isUniqueViolation(err: unknown): boolean {
  const code = (err as { code?: string } | undefined)?.code
    ?? (err as { cause?: { code?: string } } | undefined)?.cause?.code;
  return code === UNIQUE_VIOLATION;
}

/**
 * Sets the admin/host-only property code and internal name (Postgres-only —
 * never written to data/villas.json, never shown on the public site). Mirrors
 * setPropertyBookable: throws if no properties row exists for this slug yet.
 *
 * The code is stored trimmed + uppercased so it reliably matches the separate
 * Availability & Pricing Desk app's own property code (its format, e.g.
 * "ES-GA-123", is already uppercase) — see matchSiteListing in
 * availability-site-match.ts, which joins on this column. It must stay
 * unique: two site listings sharing one code would make that join ambiguous,
 * so a duplicate throws a friendly error instead of a raw constraint error
 * (same pattern the Availability Desk already uses for its own code column).
 */
export async function setPropertyIdentity(
  db: Database,
  slug: string,
  identity: { code: string | null; internalName: string | null },
): Promise<void> {
  const code = identity.code?.trim().toUpperCase() || null;
  try {
    const [updated] = await db
      .update(schema.properties)
      .set({
        code,
        internalName: identity.internalName?.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(schema.properties.slug, slug))
      .returning({ slug: schema.properties.slug });
    if (!updated) {
      throw new Error(
        `No properties row for slug "${slug}" — this villa hasn't been through the data import yet.`,
      );
    }
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new Error(`Property code "${code}" is already in use by another listing.`);
    }
    throw err;
  }
}

/**
 * Makes sure a villa from data/villas.json has a Postgres `properties` row.
 *
 * Add villa (and the legacy JSON store generally) never wrote to Postgres, so
 * a newly added villa had no row and could never appear in the New Booking
 * picker. This inserts the missing row exactly as `db:import` would
 * (is_bookable = true, host-less/Earthy-owned) and NEVER touches an existing
 * row — so an admin's manual "Bookable in Admin Bookings" toggle, code and
 * internal name are never overwritten.
 */
export async function ensurePropertyRow(db: Database, v: Villa): Promise<void> {
  if (!v.slug || !v.name) return;
  const preset = v.cancellationPolicy?.preset;
  await db
    .insert(schema.properties)
    .values({
      slug: v.slug,
      hostId: null,
      name: String(v.name),
      type: (["villa", "apartment", "hotel", "hostel"].includes(String(v.type))
        ? v.type
        : "villa") as "villa" | "apartment" | "hotel" | "hostel",
      baseNightlyPricePaise:
        typeof v.pricePerNight === "number" ? Math.round(v.pricePerNight * 100) : null,
      currency: "INR",
      cancellationPolicy:
        preset === "flexible" || preset === "moderate" || preset === "strict" ? preset : null,
      destinationSlug: v.destinationSlug ?? null,
      city: v.city ?? null,
      state: v.state ?? null,
      status: "active",
      isBookable: true,
      raw: v,
      sourceFile: "villas.json",
      importedAt: new Date(),
    })
    .onConflictDoNothing({ target: schema.properties.slug });
}

/**
 * The property selector for "New Booking": Postgres is_bookable=true rows,
 * intersected with the live website-visibility check. Draft/pending/
 * rejected/hidden/paused/archived/non-bookable properties never appear —
 * filtered here, not just hidden client-side.
 */
export async function listBookableProperties(db: Database): Promise<BookableProperty[]> {
  // Self-heal: live villas added via Add villa have no properties row yet.
  const existing = new Set(
    (await db.select({ slug: schema.properties.slug }).from(schema.properties)).map((r) => r.slug),
  );
  for (const v of getVillas()) {
    if (existing.has(v.slug)) continue;
    try {
      await ensurePropertyRow(db, v);
    } catch (err) {
      console.error(`[bookings] could not create properties row for ${v.slug}`, err);
    }
  }

  const candidates = await db.query.properties.findMany({
    where: eq(schema.properties.isBookable, true),
  });

  const results: BookableProperty[] = [];
  for (const p of candidates) {
    if (!isLiveOnWebsite(p.slug)) continue; // website is the visibility source of truth
    const villa = getVillaBySlug(p.slug);
    results.push({
      slug: p.slug,
      name: p.name,
      city: p.city,
      state: p.state,
      bedrooms: villa?.bedrooms ?? null,
      type: p.type,
      hostId: p.hostId,
      code: p.code,
      internalName: p.internalName,
    });
  }
  return results;
}

export type AvailabilityResult = { available: boolean; conflictingDates: string[] };

/**
 * Step-2 date check for a single property, once selected. Two sources,
 * queried live (never merged into storage) during the coexistence period:
 *   - legacy blocked-dates.json (manual/iCal-driven single-date blocks)
 *   - inventory_holds with status IN (active, converted), where an ACTIVE
 *     hold past its expires_at is treated as non-blocking immediately (lazy
 *     expiry — see admin-service.ts expireStaleHolds() for the batch cleanup
 *     that later writes 'expired' for real).
 */
export async function isDateRangeAvailable(
  db: Database,
  slug: string,
  checkIn: string,
  checkOut: string,
  now: Date = new Date(),
): Promise<AvailabilityResult> {
  const requested = stayRange(checkIn, checkOut);
  const conflicting = new Set<string>();

  const blocked = await getBlockedDates(slug);
  for (const day of blocked) {
    const d = parseDay(day);
    const nextDay = new Date(d.getTime() + 24 * 60 * 60 * 1000);
    if (rangesOverlap(requested, { start: d, end: nextDay })) conflicting.add(day);
  }

  const holds = await db.query.inventoryHolds.findMany({
    where: and(
      eq(schema.inventoryHolds.inventoryType, "property"),
      eq(schema.inventoryHolds.inventoryId, slug),
      inArray(schema.inventoryHolds.status, ["active", "converted"]),
    ),
  });

  for (const h of holds) {
    // Lazy expiry: an ACTIVE hold whose expiry has passed no longer blocks,
    // even though its row hasn't been physically flipped to 'expired' yet.
    if (h.status === "active" && h.expiresAt <= now) continue;
    if (rangesOverlap(requested, { start: h.startDate, end: h.endDate })) {
      conflicting.add(h.startDate.toISOString().slice(0, 10));
    }
  }

  return { available: conflicting.size === 0, conflictingDates: Array.from(conflicting).sort() };
}
