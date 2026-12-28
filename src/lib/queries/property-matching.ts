/**
 * Property Matching — Milestone 3, spec Module Four.
 *
 * Deliberately thin orchestration over THREE existing systems, not a new
 * matching engine:
 *   1. getVillas() (src/lib/data/villas.ts) — the site's own property data
 *      (images, bedrooms, amenities, list price).
 *   2. searchAvailability() (src/lib/data/availability-desk.ts) — the
 *      separate Availability & Pricing Desk app's LIVE Airbnb-sourced
 *      availability/pricing for specific dates. This is the only source of
 *      truth for "is it actually available on these dates" — never guessed.
 *   3. buildSiteListingMatcher() (src/lib/availability-site-match.ts) — the
 *      existing join between the two, already used by /admin/availability.
 *
 * "Host price" is intentionally never shown: there is no stored host list
 * price per property (hostNetRatePaise only exists per booking, negotiated
 * at booking time — see src/lib/booking/admin-service.ts), and inventing one
 * would violate the spec's own "never invent pricing" rule.
 */
import { getVillas } from "@/lib/data/villas";
import { propertyPath } from "@/lib/property-url";
import {
  isAvailabilityDeskConfigured,
  searchAvailability,
  type AvailabilityProperty,
  type AvailabilitySearchResult,
} from "@/lib/data/availability-desk";
import { buildSiteListingMatcher, type SiteListingMatch } from "@/lib/availability-site-match";
import type { Villa } from "@/lib/types";
import type { LeadRow } from "@/db/schema";

export type MatchCriteria = {
  propertyType?: "villa" | "apartment" | "hotel" | "hostel";
  location?: string;
  minGuests?: number;
  minBedrooms?: number;
  /** Guest's stated budget — candidates up to 25% over this are still
   *  shown (a budget is a guide, not a hard cutoff), just never below it. */
  budgetPerNightRupees?: number;
  privatePoolRequired?: boolean;
};

/** Derives match criteria from a lead's own stored requirements. Pure. */
export function leadToMatchCriteria(lead: LeadRow): MatchCriteria {
  const guests = (lead.adultsCount ?? 0) + (lead.childrenCount ?? 0);
  return {
    propertyType: lead.propertyType ?? undefined,
    location: lead.preferredLocation ?? undefined,
    minGuests: guests > 0 ? guests : undefined,
    minBedrooms: lead.bedrooms ?? undefined,
    budgetPerNightRupees: lead.budgetPerNightPaise != null ? lead.budgetPerNightPaise / 100 : undefined,
    privatePoolRequired: lead.privatePoolRequired,
  };
}

const BUDGET_TOLERANCE = 1.25;
const MAX_CANDIDATES = 10;

/** Filters + ranks the site's own villa list against a lead's criteria.
 *  Pure — no DB/network. */
export function filterCandidateVillas(villas: Villa[], criteria: MatchCriteria): Villa[] {
  let results = villas;
  if (criteria.propertyType) {
    results = results.filter((v) => (v.type ?? "villa") === criteria.propertyType);
  }
  if (criteria.location?.trim()) {
    const q = criteria.location.trim().toLowerCase();
    results = results.filter((v) => [v.city, v.state].filter(Boolean).join(" ").toLowerCase().includes(q));
  }
  if (criteria.minGuests) {
    results = results.filter((v) => v.maxGuests >= criteria.minGuests!);
  }
  if (criteria.minBedrooms) {
    results = results.filter((v) => v.bedrooms >= criteria.minBedrooms!);
  }
  if (criteria.privatePoolRequired) {
    results = results.filter((v) => v.amenities.includes("Private Pool"));
  }
  if (criteria.budgetPerNightRupees) {
    const ceiling = criteria.budgetPerNightRupees * BUDGET_TOLERANCE;
    results = results.filter((v) => v.pricePerNight <= ceiling);
  }
  return [...results].sort((a, b) => b.rating - a.rating).slice(0, MAX_CANDIDATES);
}

export type PropertyMatch = {
  slug: string;
  name: string;
  imageUrl?: string;
  city?: string;
  state?: string;
  bedrooms: number;
  maxGuests: number;
  hasPrivatePool: boolean;
  listPricePerNight: number;
  /** Set only when the Availability Desk had a live match for these exact
   *  dates — absent (not guessed) otherwise. */
  liveStatus?: AvailabilitySearchResult["status"];
  liveNightlyPrice?: number | null;
  liveTotalPrice?: number | null;
  liveNote?: string | null;
  /** True only when liveStatus is set and isn't "unknown" — gates whether
   *  the UI may say "available" rather than "not verified". */
  liveVerified: boolean;
  propertyUrl: string;
  /** The uploaded PDF brochure's site-relative path (e.g. "/uploads/x.pdf"),
   *  when one's been uploaded for this property — absent otherwise, never
   *  guessed. This is what staff "usually share" with a guest, so it's
   *  included in the guest-facing message alongside the property page link. */
  brochureUrl?: string;
};

/** Attaches live availability/pricing (when found) onto candidate villas.
 *  Pure — takes already-fetched data, does no I/O itself. */
export function mergeAvailability(
  candidates: Villa[],
  availabilityResults: AvailabilitySearchResult[] | null,
  matchSiteListing: ((p: Pick<AvailabilityProperty, "name" | "airbnb_url" | "code">) => SiteListingMatch | null) | null,
): PropertyMatch[] {
  const liveBySlug = new Map<string, AvailabilitySearchResult>();
  if (availabilityResults && matchSiteListing) {
    for (const r of availabilityResults) {
      const match = matchSiteListing(r.property);
      if (match) liveBySlug.set(match.slug, r);
    }
  }

  return candidates.map((v) => {
    const live = liveBySlug.get(v.slug);
    return {
      slug: v.slug,
      name: v.name,
      imageUrl: v.images[0]?.src,
      city: v.city,
      state: v.state,
      bedrooms: v.bedrooms,
      maxGuests: v.maxGuests,
      hasPrivatePool: v.amenities.includes("Private Pool"),
      listPricePerNight: v.pricePerNight,
      liveStatus: live?.status,
      liveNightlyPrice: live?.nightlyPrice ?? null,
      liveTotalPrice: live?.totalPrice ?? null,
      liveNote: live?.note ?? null,
      liveVerified: !!live && live.status !== "unknown",
      propertyUrl: propertyPath(v),
      brochureUrl: v.brochure?.url,
    };
  });
}

/** Which of four situations produced this match list — "not_configured" and
 *  "error" previously collapsed into the exact same silent fallback as
 *  "no_dates", with nothing telling staff that live-price verification
 *  itself was broken rather than simply not applicable yet. Surfaced so the
 *  UI can show a distinct warning for the two cases that mean "something's
 *  actually wrong," separate from the routine "add dates" nudge. */
export type AvailabilityCheckStatus = "no_dates" | "not_configured" | "error" | "ok";

export type MatchingPropertiesResult = {
  matches: PropertyMatch[];
  availabilityCheck: AvailabilityCheckStatus;
};

/** The real orchestrator: candidate villas filtered from the lead's stated
 *  requirements, with live availability merged in when dates are known and
 *  the Availability Desk is configured. Never throws on a missing/failed
 *  Availability Desk call — falls back to unverified list-price candidates,
 *  exactly like /admin/availability already does — but now reports which of
 *  the four situations actually applied, instead of discarding that. */
export async function findMatchingPropertiesWithStatus(lead: LeadRow): Promise<MatchingPropertiesResult> {
  const criteria = leadToMatchCriteria(lead);
  const candidates = filterCandidateVillas(getVillas(), criteria);

  if (!lead.checkIn || !lead.checkOut) {
    return { matches: mergeAvailability(candidates, null, null), availabilityCheck: "no_dates" };
  }
  if (!isAvailabilityDeskConfigured()) {
    return { matches: mergeAvailability(candidates, null, null), availabilityCheck: "not_configured" };
  }

  const result = await searchAvailability({
    checkIn: lead.checkIn,
    checkOut: lead.checkOut,
    adults: lead.adultsCount ?? 1,
    children: lead.childrenCount ?? 0,
  });
  if ("error" in result) {
    return { matches: mergeAvailability(candidates, null, null), availabilityCheck: "error" };
  }

  const matcher = await buildSiteListingMatcher();
  return { matches: mergeAvailability(candidates, result.results, matcher), availabilityCheck: "ok" };
}

/** Thin wrapper over findMatchingPropertiesWithStatus for the two callers
 *  (the preview/share actions) that only ever needed the matches array —
 *  kept so neither needs to change. */
export async function findMatchingProperties(lead: LeadRow): Promise<PropertyMatch[]> {
  const { matches } = await findMatchingPropertiesWithStatus(lead);
  return matches;
}

/** Moved to property-sharing-message.ts (pure, no server-only imports) so
 *  the Share-with-Guest column can call it directly client-side with no
 *  round-trip. Re-exported here so actions.ts's existing import keeps
 *  working unchanged. */
export { buildPropertySharingMessage } from "./property-sharing-message";
