import { getDb } from "@/db/client";
import { getVillasWithHidden } from "@/lib/data/villas";
import type { AvailabilityProperty } from "@/lib/data/availability-desk";

export interface SiteListingMatch {
  slug: string;
  name: string;
}

function airbnbRoomId(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = url.match(/\/rooms\/(\d+)/);
  return m ? m[1] : null;
}

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeCode(code: string | null | undefined): string | null {
  const trimmed = code?.trim().toUpperCase();
  return trimmed ? trimmed : null;
}

/**
 * Matches Availability Desk properties to their listing on the site, so the
 * admin can jump straight from "Manage Properties" to the live page.
 *
 * Three signals, checked in order of how explicit/trustworthy they are:
 *   1. Property code — an admin manually set the SAME code (e.g. "ES-GA-123")
 *      on both sides specifically to assert "this is the same listing". Most
 *      trustworthy because it's a deliberate human assertion, and unique on
 *      both sides (properties.code here, properties.code's own UNIQUE
 *      constraint in the Availability Desk's SQLite db).
 *   2. Airbnb room id shared by both sides' listing URLs.
 *   3. An exact (normalized) name match, but only when that name is unique
 *      among site villas — looser matching (partial/fuzzy names) produced
 *      false positives in testing, e.g. every "Casa ..." property matching
 *      every "Casa ..." villa on a shared first word.
 * A property matching none of these is left unmatched rather than guessed
 * at — many Availability Desk entries (sub-units never listed individually,
 * third-party/competitor listings tracked for pricing only) have no site
 * listing at all, and that's expected, not a bug.
 */
export async function buildSiteListingMatcher() {
  const villas = getVillasWithHidden();
  const codeRows = await getDb().query.properties.findMany({
    columns: { slug: true, code: true },
  });
  const codeBySlug = new Map(codeRows.map((r) => [r.slug, r.code]));

  const byCode = new Map<string, SiteListingMatch>();
  const byRoomId = new Map<string, SiteListingMatch>();
  const byName = new Map<string, SiteListingMatch[]>();

  for (const v of villas) {
    const match: SiteListingMatch = { slug: v.slug, name: v.name };
    const code = normalizeCode(codeBySlug.get(v.slug));
    if (code) byCode.set(code, match);
    for (const ext of v.externalListings ?? []) {
      const rid = airbnbRoomId(ext.url);
      if (rid) byRoomId.set(rid, match);
    }
    const key = normalizeName(v.name);
    const list = byName.get(key) ?? [];
    list.push(match);
    byName.set(key, list);
  }

  return function matchSiteListing(
    property: Pick<AvailabilityProperty, "name" | "airbnb_url" | "code">
  ): SiteListingMatch | null {
    const code = normalizeCode(property.code);
    if (code) {
      const byC = byCode.get(code);
      if (byC) return byC;
    }
    const rid = airbnbRoomId(property.airbnb_url);
    if (rid) {
      const byRoom = byRoomId.get(rid);
      if (byRoom) return byRoom;
    }
    const candidates = byName.get(normalizeName(property.name));
    if (candidates && candidates.length === 1) return candidates[0];
    return null;
  };
}
