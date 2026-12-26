import type { ReactNode } from "react";
import { getAmenityIcon } from "@/lib/amenity-icons";

export type StayInfoItem = {
  label: string;
  /** Already-rendered icon element (e.g. `<Wifi className="..." />`), not a
   *  bare component reference — a bare function can't cross the
   *  Server→Client boundary once this travels into a client modal, but a
   *  rendered element (same pattern the page's own Amenities section uses)
   *  can. */
  icon: ReactNode;
};

/**
 * "Stay Information" (Rules & Policies modal #3) has no dedicated field on
 * Villa — it's derived from the same amenities/facilities free-text arrays
 * the page already merges for the Amenities section, via keyword match
 * (same idiom as the page's own `chefAvailable`/`petsAllowed`). Only items
 * that actually match something configured for the property are returned —
 * nothing here is invented.
 */
const STAY_INFO_MATCHERS: Array<{ keywords: string[]; label: string }> = [
  { keywords: ["wi-fi", "wifi"], label: "Wi-Fi available" },
  { keywords: ["pet friendly"], label: "Pet-friendly property" },
  { keywords: ["wheelchair"], label: "Wheelchair accessible" },
  { keywords: ["power backup"], label: "Power backup" },
  { keywords: ["cctv", "security camera"], label: "CCTV on the premises" },
  {
    keywords: ["caretaker", "building staff", "housekeeping"],
    label: "Caretaker / staff on site",
  },
  { keywords: ["self check-in"], label: "Self check-in" },
  { keywords: ["smoking allowed"], label: "Smoking allowed" },
  { keywords: ["mobile network", "network coverage", "cellular"], label: "Mobile network connectivity" },
  { keywords: ["food restriction", "dietary"], label: "Food restrictions noted" },
  { keywords: ["property layout", "floor plan"], label: "Property layout details available" },
];

/** `merged` should already be deduplicated amenities+facilities, in their
 *  original casing (icon lookup lowercases internally). */
export function buildStayInfoItems(merged: string[]): StayInfoItem[] {
  const items: StayInfoItem[] = [];
  const seenLabels = new Set<string>();

  for (const matcher of STAY_INFO_MATCHERS) {
    if (seenLabels.has(matcher.label)) continue;
    const match = merged.find((name) =>
      matcher.keywords.some((k) => name.toLowerCase().includes(k)),
    );
    if (!match) continue;
    seenLabels.add(matcher.label);
    const Icon = getAmenityIcon(match);
    items.push({
      label: matcher.label,
      icon: (
        <Icon
          className="mt-0.5 h-4.5 w-4.5 shrink-0 text-sage"
          strokeWidth={1.5}
          aria-hidden="true"
        />
      ),
    });
  }

  return items;
}
