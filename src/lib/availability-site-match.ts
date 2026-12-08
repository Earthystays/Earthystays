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

/**
 * Matches Availability Desk properties to their listing on the site, so the
 * admin can jump straight from "Manage Properties" to the live page.
 *
 * Only two signals are trusted, both unambiguous: the Airbnb room id shared
 * by both sides' listing URLs, and an exact (normalized) name match when
 * that name is unique among site villas. Looser matching (partial/fuzzy
 * names) produced false positives in testing — e.g. every "Casa ..."
 * property matching every "Casa ..." villa on a shared first word — so a
 * property with neither signal is left unmatched rather than guessed at.
 */
export function buildSiteListingMatcher() {
  const villas = getVillasWithHidden();

  const byRoomId = new Map<string, SiteListingMatch>();
  const byName = new Map<string, SiteListingMatch[]>();

  for (const v of villas) {
    const match: SiteListingMatch = { slug: v.slug, name: v.name };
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
    property: Pick<AvailabilityProperty, "name" | "airbnb_url">
  ): SiteListingMatch | null {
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
