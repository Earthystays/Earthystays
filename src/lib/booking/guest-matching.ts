/**
 * Guest matching / dedup for admin-created bookings. Phase 1.
 *
 * Normalized phone number is the PRIMARY dedup key — never create a second
 * users row for a phone number that (once normalized) already exists. Email
 * is a secondary, search-only identifier: it can help find a guest but never
 * blocks/dedupes creation the way phone does.
 */
import { eq } from "drizzle-orm";
import type { Database, Tx } from "../../db/client";
import * as schema from "../../db/schema";

/**
 * Normalize an Indian phone number to digits-only, country-code-prefixed
 * form (e.g. "+91 96571-00004" / "096571 00004" / "9657100004" all become
 * "919657100004"). Returns null for anything that doesn't parse to a
 * plausible 10-digit Indian mobile number. Deliberately simple for Phase 1 —
 * broaden if/when international guests need first-class support.
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  return null; // unparseable — stored as null, never guessed at
}

export type GuestSearchResult = {
  id: string;
  fullName: string;
  phone: string | null;
  email: string;
};

/** Search by normalized phone first (exact dedup key), falling back to a
 *  loose email match. Phone match always wins when both are supplied. */
export async function searchGuests(
  db: Database,
  query: { phone?: string; email?: string },
): Promise<GuestSearchResult[]> {
  const normalized = normalizePhone(query.phone);
  if (normalized) {
    const rows = await db.query.users.findMany({
      where: eq(schema.users.phoneNormalized, normalized),
    });
    if (rows.length > 0) {
      return rows.map((r) => ({ id: r.id, fullName: r.fullName, phone: r.phone, email: r.email }));
    }
  }
  if (query.email) {
    const rows = await db.query.users.findMany({
      where: eq(schema.users.email, query.email.trim().toLowerCase()),
    });
    return rows.map((r) => ({ id: r.id, fullName: r.fullName, phone: r.phone, email: r.email }));
  }
  return [];
}

export type FindOrCreateGuestInput = {
  fullName: string;
  phone: string; // required — the dedup key
  /** Optional — the admin Bookings UI never requires a guest email. When
   *  absent, a synthetic, never-emailed placeholder is stored instead (see
   *  below) so the NOT NULL users.email column still holds something unique
   *  and traceable back to the phone, without widening that constraint for
   *  every other caller of the `users` table. */
  email?: string;
  whatsapp?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
};

/**
 * Find an existing guest by normalized phone, or create one. Never creates a
 * duplicate for a phone number that already normalizes to an existing row —
 * the unique index on users.phone_normalized backstops this at the DB level
 * even under a race; this function makes the common case a clean lookup
 * instead of relying on the constraint violation.
 */
export async function findOrCreateGuest(
  tx: Tx,
  input: FindOrCreateGuestInput,
): Promise<{ id: string; created: boolean }> {
  const normalized = normalizePhone(input.phone);
  if (!normalized) {
    throw new Error(`Could not normalize phone number: ${input.phone}`);
  }

  const existing = await tx.query.users.findFirst({
    where: eq(schema.users.phoneNormalized, normalized),
  });
  if (existing) return { id: existing.id, created: false };

  const id = `usr_${normalized}`; // stable, deterministic, human-legible id
  const email = input.email?.trim().toLowerCase() || `${normalized}@guest.earthystays.internal`;
  await tx.insert(schema.users).values({
    id,
    fullName: input.fullName,
    phone: input.phone,
    phoneNormalized: normalized,
    email,
    whatsapp: input.whatsapp?.trim() || null,
    address: input.address?.trim() || null,
    city: input.city?.trim() || null,
    state: input.state?.trim() || null,
    country: input.country?.trim() || null,
    role: "guest",
  });
  return { id, created: true };
}
