"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { VillaCard } from "@/components/villa-card";
import { ScrollSlider } from "@/components/scroll-slider";
import { slugify } from "@/lib/slug";
import type { Villa } from "@/lib/types";

/**
 * Client-side location filter for the Featured Villas / Apartments rows
 * on the home page. Renders a horizontal scroll of city chips (computed
 * from the property list) above a swipeable card slider. Tapping a chip
 * narrows the slider to only show properties in that city.
 *
 * The chip row is mobile-first horizontal scroll; on desktop it wraps.
 */
export function LocationChipsFilter({
  properties,
  allProperties,
  loggedIn,
  wishlist,
  kind = "villa",
}: {
  /** Default-tab properties — typically the featured ones. */
  properties: Villa[];
  /** Full list of properties for this section's type. Drives the chip
   *  list (so every city with a villa shows up, not just cities that
   *  happen to have a featured one) and supplies results when a city
   *  chip is selected. Falls back to `properties` if omitted. */
  allProperties?: Villa[];
  loggedIn: boolean;
  wishlist: Set<string>;
  /** Drives where the "Explore more" tile links — /villas or /apartments. */
  kind?: "villa" | "apartment";
}) {
  const [activeCity, setActiveCity] = useState<string | null>(null);
  const fullList = allProperties ?? properties;
  const listingBase = kind === "apartment" ? "/apartments" : "/villas";

  // Build the "Explore more" link — when a city chip is active, point at
  // the filtered listing for that city; otherwise the global listing.
  const exploreHref = (() => {
    if (!activeCity) return listingBase;
    const sample = fullList.find((v) => (v.city ?? "").trim() === activeCity);
    if (!sample) return listingBase;
    const stateSlug = sample.destinationSlug;
    const citySlug = slugify(activeCity);
    return `${listingBase}?state=${stateSlug}&city=${citySlug}`;
  })();

  const cities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of fullList) {
      const c = (v.city ?? "").trim();
      if (!c) continue;
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name]) => name);
  }, [fullList]);

  const filtered = activeCity
    ? fullList.filter((v) => (v.city ?? "").trim() === activeCity)
    : properties.slice(0, 8);

  return (
    <div className="mt-8">
      {/* City chips — horizontal scroll on mobile, wraps on desktop */}
      {cities.length > 1 && (
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:px-0">
          <ChipButton
            label="All"
            active={activeCity === null}
            onClick={() => setActiveCity(null)}
          />
          {cities.map((c) => (
            <ChipButton
              key={c}
              label={c}
              active={activeCity === c}
              onClick={() => setActiveCity(c)}
            />
          ))}
        </div>
      )}

      {/* Card slider — single big card on mobile (swipe), grid on tablet/desktop.
          Below md (768px): horizontal snap-scroll carousel. md–lg (768–1279px):
          2-column grid. xl+ (1280px): 4-column grid. */}
      <ScrollSlider className="mt-6 -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-pl-5 px-5 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:grid md:grid-cols-2 md:gap-6 md:overflow-visible md:px-0 md:pb-0 xl:grid-cols-4">
        {filtered.map((v) => (
          <div
            key={v.slug}
            className="w-[80vw] shrink-0 snap-start md:w-auto md:shrink"
          >
            <VillaCard
              villa={v}
              loggedIn={loggedIn}
              inWishlist={wishlist.has(v.slug)}
            />
          </div>
        ))}
        {/* Mobile-only "Explore more" tile at the end of the slider — narrow
            vertical strip matching the StayVista reference: thin border, white
            interior, centered uppercase text wrapping onto two lines. Links
            to the filtered listing for the active city, or all properties of
            this kind when no city is selected. Hidden on tablet/desktop (md+)
            since the grid above already shows everything. */}
        {filtered.length > 0 && (
          <Link
            href={exploreHref}
            aria-label={`Explore more ${kind === "apartment" ? "apartments" : "villas"}${activeCity ? ` in ${activeCity}` : ""}`}
            className="flex h-28 w-[28vw] max-w-[120px] shrink-0 snap-start self-center items-center justify-center rounded-lg border border-border bg-background px-3 text-center text-sm font-semibold uppercase tracking-wider text-foreground transition-colors hover:bg-muted md:hidden"
          >
            <span>
              Explore
              <br />
              More
            </span>
          </Link>
        )}
      </ScrollSlider>

      {filtered.length === 0 && activeCity && (
        <p className="mt-6 text-center text-sm text-muted-foreground">
          No stays in {activeCity} yet.
        </p>
      )}
    </div>
  );
}

function ChipButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 rounded-md border px-4 py-2 text-sm font-medium transition-colors ${
        active
          ? "border-foreground bg-foreground text-background"
          : "border-border bg-background text-foreground hover:bg-muted"
      }`}
    >
      {label}
    </button>
  );
}
