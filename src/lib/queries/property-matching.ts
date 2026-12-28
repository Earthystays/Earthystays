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

const SHARE_DATE_FMT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });

function formatMoney(rupees: number): string {
  return `₹${Math.round(rupees).toLocaleString("en-IN")}`;
}

/** "15 Jan 2027 – 18 Jan 2027 (3 nights) · 4 guests" — echoes the guest's
 *  own stated dates/party size back to them so the message is self-
 *  contained (no need to scroll up their own conversation to recall what
 *  they're being quoted for), and null when there's nothing to say. */
function buildStaySummaryLine(lead: LeadRow): string | null {
  const guests = (lead.adultsCount ?? 0) + (lead.childrenCount ?? 0);
  const guestsPart = guests > 0 ? `${guests} guest${guests === 1 ? "" : "s"}` : null;

  if (!lead.checkIn || !lead.checkOut) {
    return guestsPart ? `Your stay: flexible dates · ${guestsPart}` : null;
  }
  const nights = Math.max(
    0,
    Math.round((new Date(lead.checkOut).getTime() - new Date(lead.checkIn).getTime()) / 86400000),
  );
  const dates = `${SHARE_DATE_FMT.format(new Date(lead.checkIn))} – ${SHARE_DATE_FMT.format(new Date(lead.checkOut))}`;
  const nightsPart = `${nights} night${nights === 1 ? "" : "s"}`;
  return `Your stay: ${dates} (${nightsPart})${guestsPart ? ` · ${guestsPart}` : ""}`;
}

/** Never invents a price or an availability status: uses live data when
 *  verified, otherwise says plainly that it still needs checking.
 *  `overrideNightlyRupees` is a staff-entered quote — e.g. a negotiated or
 *  marked-up rate that's deliberately different from both the website's
 *  list price and the Airbnb-sourced live price — and always wins over
 *  both when present, since it's the number staff actually chose to send. */
function buildPriceAndAvailabilityLine(p: PropertyMatch, overrideNightlyRupees?: number): string {
  if (overrideNightlyRupees != null) {
    const status = p.liveVerified
      ? p.liveStatus === "available"
        ? " — available for your dates"
        : " — please check availability for your dates"
      : "";
    return `${formatMoney(overrideNightlyRupees)}/night${status}`;
  }
  if (!p.liveVerified) {
    return `from ${formatMoney(p.listPricePerNight)}/night — confirming live availability for your dates`;
  }
  if (p.liveNightlyPrice == null) {
    return "price pending — please check availability for your dates";
  }
  const total = p.liveTotalPrice != null ? ` (${formatMoney(p.liveTotalPrice)} total)` : "";
  const status = p.liveStatus === "available" ? "available for your dates" : "please check availability for your dates";
  return `${formatMoney(p.liveNightlyPrice)}/night${total} — ${status}`;
}

/** Consolidated, guest-facing property-sharing message — deliberately plain
 *  text (WhatsApp/Instagram paste target), but laid out with consistent
 *  indentation per field so it reads cleanly regardless of channel.
 *  `customNote` is a staff-chosen Quick Reply (already rendered with its own
 *  placeholders) dropped in right after the stay summary — an optional,
 *  personalized opening before the structured property list. `priceOverrides`
 *  (keyed by property slug) lets staff quote their own per-night rate
 *  instead of the website's list price or the Airbnb-sourced live price —
 *  for whenever what's actually offered to this guest differs from both. */
export function buildPropertySharingMessage(
  lead: LeadRow,
  selected: PropertyMatch[],
  opts?: { customNote?: string; priceOverrides?: Record<string, number> },
): string {
  const lines: string[] = [];
  lines.push(`Hi ${lead.guestName}!`);
  lines.push("");

  const stayLine = buildStaySummaryLine(lead);
  if (stayLine) {
    lines.push(stayLine);
    lines.push("");
  }

  if (opts?.customNote) {
    lines.push(opts.customNote);
    lines.push("");
  }

  lines.push(
    `Here ${selected.length === 1 ? "is" : "are"} ${selected.length} ${selected.length === 1 ? "option" : "options"} matching your requirements:`,
  );
  lines.push("");

  selected.forEach((p, i) => {
    const place = [p.city, p.state].filter(Boolean).join(", ");
    lines.push(`${i + 1}. ${p.name}${place ? ` — ${place}` : ""}`);
    lines.push(`   ${p.bedrooms} BHK · up to ${p.maxGuests} guests${p.hasPrivatePool ? " · private pool" : ""}`);
    lines.push(`   ${buildPriceAndAvailabilityLine(p, opts?.priceOverrides?.[p.slug])}`);
    lines.push(`   View & check availability: https://earthystays.com${p.propertyUrl}`);
    if (p.brochureUrl) lines.push(`   Property brochure (PDF): https://earthystays.com${p.brochureUrl}`);
    if (i < selected.length - 1) lines.push("");
  });

  lines.push("");
  lines.push("Let me know which one you'd like, or if you'd like to see more options!");
  return lines.join("\n");
}
