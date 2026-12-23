import type { Destination, Image } from "@/lib/types";
import { getVillasByCity } from "@/lib/data/villas";

/**
 * Destinations are now STATES. Each state has a list of cities.
 * URL structure:
 *   /locations                    → list of states
 *   /locations/[state-slug]       → state page (cities + all villas in state)
 *   /locations/[state]/[city]     → city page (villas in that city)
 *
 * Villa.destinationSlug stores the STATE slug.
 * Villa.city stores the city display name (slug derived via slugify()).
 */
export const destinations: Destination[] = [
  {
    slug: "goa",
    name: "Goa",
    region: "West India",
    blurb: "Beachfront sundowners, Portuguese villas, palm-fringed pools.",
    description:
      "From quiet northern coves to the buzz of the southern beaches, our Goa villas pair coastal calm with the state's signature easy hospitality. Wake to coconut groves, swim before breakfast, dine on freshly grilled fish under the stars.",
    image: {
      src: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1600&q=80",
      alt: "Coastal villa with private pool in Goa",
    },
    cities: [
      {
        slug: "north-goa",
        name: "North Goa",
        blurb: "Anjuna, Vagator, Assagao — buzzy beaches, cafe-lined lanes.",
        image: {
          src: "https://images.unsplash.com/photo-1582610116397-edb318620f90?auto=format&fit=crop&w=1600&q=80",
          alt: "Cliffside pool in North Goa",
        },
      },
      {
        slug: "south-goa",
        name: "South Goa",
        blurb: "Palolem, Cavelossim — quieter sands, longer mornings.",
        image: {
          src: "https://images.unsplash.com/photo-1505881502353-a1986add3762?auto=format&fit=crop&w=1600&q=80",
          alt: "Quiet beach in South Goa",
        },
      },
      {
        slug: "nerul",
        name: "Nerul",
        blurb: "A quiet riverside village minutes from Candolim's beaches.",
        image: {
          src: "https://images.unsplash.com/photo-1587922546307-776227941871?auto=format&fit=crop&w=1600&q=80",
          alt: "Riverside village scene in Nerul, Goa",
        },
      },
    ],
  },
  {
    slug: "maharashtra",
    name: "Maharashtra",
    region: "West India",
    blurb: "Sahyadri hill homes and harbour-side villas, all near Mumbai.",
    description:
      "From the misty Sahyadri plateau above Lonavala to the casuarina coast of Alibaug, Maharashtra's villas are built for the weekend escape — a couple of hours from the city, a world away in feel.",
    image: {
      src: "https://images.unsplash.com/photo-1518302057166-c990a3585cc3?auto=format&fit=crop&w=1600&q=80",
      alt: "Hillside villa overlooking the Sahyadri range",
    },
    cities: [
      {
        slug: "lonavala",
        name: "Lonavala",
        blurb: "Misty plateau, infinity pools, monsoon waterfalls.",
        image: {
          src: "https://images.unsplash.com/photo-1518302057166-c990a3585cc3?auto=format&fit=crop&w=1600&q=80",
          alt: "Hilltop villa overlooking the Sahyadri range",
        },
      },
      {
        slug: "alibaug",
        name: "Alibaug",
        blurb: "Beach boltholes across the harbour from Mumbai.",
        image: {
          src: "https://images.unsplash.com/photo-1499793983690-e29da59ef1c2?auto=format&fit=crop&w=1600&q=80",
          alt: "Coastal villa with pool in Alibaug",
        },
      },
    ],
  },
  {
    slug: "rajasthan",
    name: "Rajasthan",
    region: "North India",
    blurb: "Heritage havelis, palace views, hand-carved jharokhas.",
    description:
      "Stay where royalty once did. Rajasthan villas range from restored haveli courtyards in Udaipur to fort-side homes elsewhere — all within reach of the state's soft evening light and slow rhythms.",
    image: {
      src: "https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=1600&q=80",
      alt: "Heritage haveli with courtyard in Udaipur",
    },
    cities: [
      {
        slug: "udaipur",
        name: "Udaipur",
        blurb: "Lakeside heritage homes with City Palace views.",
        image: {
          src: "https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=1600&q=80",
          alt: "Heritage haveli with courtyard in Udaipur",
        },
      },
    ],
  },
  {
    slug: "karnataka",
    name: "Karnataka",
    region: "South India",
    blurb: "Coffee estates, river streams, cardamom-scented air.",
    description:
      "Karnataka's villa country sits in the Western Ghats — Coorg's plantations, Chikmagalur's mist. Estate-style stays with trails through the coffee, chefs who cook the Kodava classics, and birdsong instead of traffic.",
    image: {
      src: "https://images.unsplash.com/photo-1470240731273-7821a6eeb6bd?auto=format&fit=crop&w=1600&q=80",
      alt: "Coffee estate villa in Coorg",
    },
    cities: [
      {
        slug: "coorg",
        name: "Coorg",
        blurb: "Working coffee estates, walking trails, mountain rivers.",
        image: {
          src: "https://images.unsplash.com/photo-1470240731273-7821a6eeb6bd?auto=format&fit=crop&w=1600&q=80",
          alt: "Coffee estate in Coorg",
        },
      },
    ],
  },
  {
    slug: "himachal-pradesh",
    name: "Himachal Pradesh",
    region: "Himalayas",
    blurb: "Pine cabins, snow-capped views, mountain-river quiet.",
    description:
      "Above the apple orchards of Old Manali, our cabins lean into the cold — log fires, wool throws, plate-glass windows onto the Beas valley and the high snows beyond.",
    image: {
      src: "https://images.unsplash.com/photo-1551522435-a13afa10f103?auto=format&fit=crop&w=1600&q=80",
      alt: "Wooden cabin in the Himalayas near Manali",
    },
    cities: [
      {
        slug: "manali",
        name: "Manali",
        blurb: "Deodar groves, valley views, fireplaces.",
        image: {
          src: "https://images.unsplash.com/photo-1551522435-a13afa10f103?auto=format&fit=crop&w=1600&q=80",
          alt: "Cabin in the deodars near Manali",
        },
      },
    ],
  },
];

import { readJsonSync } from "@/lib/storage";

/**
 * Admin-added locations live in data/admin-locations.json and merge with
 * the bundled seed. This lets the admin grow the location list without
 * code changes.
 */
type AdminLocations = {
  states?: Destination[];
  citiesByState?: Record<string, Destination["cities"]>;
  deletedStates?: string[]; // slugs of states removed via admin
  deletedCities?: Record<string, string[]>; // state-slug → city-slugs removed
  /** Localities under each city: state-slug → city-slug → location[] */
  locationsByCity?: Record<string, Record<string, { slug: string; name: string }[]>>;
  /** Soft-deleted localities (only matters for seed locations) */
  deletedLocations?: Record<string, Record<string, string[]>>;
};

function loadAdminLocations(): AdminLocations {
  return readJsonSync<AdminLocations>("admin-locations.json", {});
}

/**
 * Returns the full merged list: seed + admin-added, minus anything the
 * admin has explicitly deleted. Used by every consumer that displays the
 * destination list (header dropdown, locations page, search bar, etc.).
 */
function attachLocations(
  stateSlug: string,
  cities: Destination["cities"],
  admin: AdminLocations,
): Destination["cities"] {
  const byCity = admin.locationsByCity?.[stateSlug] ?? {};
  const deleted = admin.deletedLocations?.[stateSlug] ?? {};
  return cities.map((c) => {
    const extras = byCity[c.slug] ?? [];
    const removed = new Set(deleted[c.slug] ?? []);
    const seed = (c.locations ?? []).filter((l) => !removed.has(l.slug));
    const merged = [
      ...seed,
      ...extras.filter((e) => !seed.some((s) => s.slug === e.slug)),
    ];
    return merged.length > 0 ? { ...c, locations: merged } : c;
  });
}

export function getAllDestinations(): Destination[] {
  const admin = loadAdminLocations();
  const deletedStates = new Set(admin.deletedStates ?? []);
  const out: Destination[] = [];

  for (const d of destinations) {
    if (deletedStates.has(d.slug)) continue;
    const deletedCities = new Set(admin.deletedCities?.[d.slug] ?? []);
    const extraCities = admin.citiesByState?.[d.slug] ?? [];
    const cities = [
      ...d.cities.filter((c) => !deletedCities.has(c.slug)),
      ...extraCities.filter(
        (c) => !d.cities.some((sc) => sc.slug === c.slug),
      ),
    ];
    out.push({ ...d, cities: attachLocations(d.slug, cities, admin) });
  }

  // Admin-added states (not in seed)
  for (const s of admin.states ?? []) {
    if (deletedStates.has(s.slug)) continue;
    if (destinations.some((d) => d.slug === s.slug)) continue;
    const cities = admin.citiesByState?.[s.slug] ?? [];
    out.push({ ...s, cities: attachLocations(s.slug, cities, admin) });
  }

  return out;
}

/**
 * Flattens every state's cities into a single city-level list — e.g. Goa's
 * "North Goa" and "South Goa" become two separate entries instead of one
 * "Goa" entry. Used anywhere destinations are shown to guests (homepage,
 * /locations grid, footer strip) so the card they see is the actual place
 * a property sits in, not the broader state.
 */
export type CityDestination = {
  slug: string;
  stateSlug: string;
  stateName: string;
  region: string;
  name: string;
  blurb: string;
  image: Image;
};

export function getAllCityDestinations(): CityDestination[] {
  return getAllDestinations().flatMap((state) =>
    state.cities.map((city) => ({
      slug: city.slug,
      stateSlug: state.slug,
      stateName: state.name,
      region: state.region,
      name: city.name,
      blurb: city.blurb,
      image: city.image,
    })),
  );
}

export function getStateBySlug(slug: string) {
  return getAllDestinations().find((d) => d.slug === slug);
}

export function getCityInState(stateSlug: string, citySlug: string) {
  const state = getStateBySlug(stateSlug);
  if (!state) return undefined;
  const city = state.cities.find((c) => c.slug === citySlug);
  if (!city) return undefined;
  return { state, city };
}

/**
 * Tells the loader whether a slug is part of the bundled seed (read-only,
 * can be hidden via deletedStates) or admin-added (fully removable).
 */
export function isSeedState(slug: string): boolean {
  return destinations.some((d) => d.slug === slug);
}

export function isSeedCity(stateSlug: string, citySlug: string): boolean {
  const state = destinations.find((d) => d.slug === stateSlug);
  return state ? state.cities.some((c) => c.slug === citySlug) : false;
}

export type TopCityForState = { name: string; href: string };

/**
 * For each state, the name + href of the city with the most listed
 * properties. Entry points that used to send guests to a state-wide
 * listing (the nav menu's "By Destination" column, "Where to find X"
 * chips on collection pages) use this to route straight to — and label
 * as — a specific city instead of the broader state. States with zero
 * inventory are omitted so callers can fall back to the plain state
 * link/label.
 */
export function getTopCityByState(): Record<string, TopCityForState> {
  const out: Record<string, TopCityForState> = {};
  for (const state of getAllDestinations()) {
    let best: { slug: string; name: string; count: number } | undefined;
    for (const city of state.cities) {
      const count = getVillasByCity(state.slug, city.slug).length;
      if (!best || count > best.count) best = { slug: city.slug, name: city.name, count };
    }
    if (best && best.count > 0) {
      out[state.slug] = {
        name: best.name,
        href: `/locations/${state.slug}/${best.slug}`,
      };
    }
  }
  return out;
}
