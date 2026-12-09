import type { Metadata } from "next";
import { getAllCityDestinations } from "@/lib/data/locations";
import { getVillasByCity } from "@/lib/data/villas";
import { getCityCover } from "@/lib/data/location-covers";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { DestinationsEditorial } from "@/components/destinations-editorial";
import { getViewScoresSync as getDestinationScoresSync } from "@/lib/data/destination-views";

export const metadata: Metadata = {
  title: "Explore Destinations — Villas & Stays Across India",
  description:
    "From Goa's beaches to Himachal's hills — explore handpicked villas and apartments by state and city, all vetted for quality and comfort.",
  alternates: { canonical: "/locations" },
};

export default function LocationsPage() {
  const scores = getDestinationScoresSync();
  const destinations = getAllCityDestinations()
    .map((c) => {
      const key = `${c.stateSlug}/${c.slug}`;
      return {
        key,
        name: c.name,
        href: `/locations/${c.stateSlug}/${c.slug}`,
        cover: getCityCover(c.stateSlug, c.slug) ?? c.image.src,
        alt: c.image.alt,
        count: getVillasByCity(c.stateSlug, c.slug).length,
        score: scores[key] ?? 0,
      };
    })
    .filter((c) => c.count > 0)
    // Most-clicked destinations first; ties broken by property count,
    // then alphabetically.
    .sort(
      (a, b) =>
        b.score - a.score || b.count - a.count || a.name.localeCompare(b.name),
    );

  return (
    <div>
      <div className="container-page pt-8 lg:pt-10">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Locations" }]} />
      </div>
      <DestinationsEditorial destinations={destinations} />
    </div>
  );
}
