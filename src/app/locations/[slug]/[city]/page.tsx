import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { destinations, getCityInState } from "@/lib/data/locations";
import {
  searchVillas,
  getAllAmenities,
  getPriceBounds,
  getVillasByCity,
  type VillaFilters as Filters,
} from "@/lib/data/villas";
import { VillaListItem } from "@/components/villa-list-item";
import { MobileFiltersDrawer } from "@/components/mobile-filters-drawer";
import { VillaFiltersSidebar } from "@/components/villa-filters-sidebar";
import { SortDropdown } from "@/components/sort-dropdown";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { BreadcrumbJsonLd } from "@/components/jsonld-breadcrumb";
import { ItemListJsonLd } from "@/components/jsonld-item-list";
import { getCurrentUser } from "@/lib/session";
import { propertyPath } from "@/lib/property-url";
import { DestinationViewTracker } from "@/components/destination-view-tracker";
import { PaginationLinks, LISTING_PAGE_SIZE } from "@/components/pagination-links";

type PageProps = {
  params: Promise<{ slug: string; city: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function readNumber(v: string | string[] | undefined): number | undefined {
  if (!v) return undefined;
  const s = Array.isArray(v) ? v[0] : v;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function readStringArray(v: string | string[] | undefined): string[] {
  if (!v) return [];
  return Array.isArray(v) ? v : [v];
}

export async function generateStaticParams() {
  const out: Array<{ slug: string; city: string }> = [];
  for (const d of destinations) {
    for (const c of d.cities) {
      out.push({ slug: d.slug, city: c.slug });
    }
  }
  return out;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, city } = await params;
  const found = getCityInState(slug, city);
  if (!found) return { title: "Not found" };
  const { state, city: cityData } = found;
  const count = getVillasByCity(state.slug, cityData.slug).length;
  const stayWord = count === 1 ? "stay" : "stays";
  return {
    title: `Villas & Apartments in ${cityData.name}, ${state.name}`,
    // `cityData.blurb` is real editorial copy but only ~60 chars on its
    // own — padded out with the actual listing count rather than invented
    // neighbourhood detail (no longer-form city description exists yet).
    description: `${cityData.blurb} Browse ${count} handpicked ${stayWord} in ${cityData.name}, ${state.name} — private pools, local hosts, and easy direct booking with Earthy Stays.`,
    alternates: { canonical: `/locations/${state.slug}/${cityData.slug}` },
    openGraph: { images: [cityData.image.src] },
  };
}

export default async function CityPage({ params, searchParams }: PageProps) {
  const { slug, city } = await params;
  const found = getCityInState(slug, city);
  if (!found) notFound();
  const { state, city: cityData } = found;
  const basePath = `/locations/${state.slug}/${cityData.slug}`;

  const sp = await searchParams;
  const filters: Filters = {
    // No `type` filter — location pages show every property type in the
    // city (villas + apartments), matching the old getVillasByCity behavior.
    state: state.slug,
    city: cityData.slug,
    guests: readNumber(sp.guests),
    bedrooms: readNumber(sp.rooms),
    minPrice: readNumber(sp.minPrice),
    maxPrice: readNumber(sp.maxPrice),
    amenities: readStringArray(sp.amenity),
    sort: typeof sp.sort === "string" ? (sp.sort as Filters["sort"]) : undefined,
  };
  const results = searchVillas(filters);

  // "Earthy Recommends" rhythm: ONE editorial card after every 6 standard
  // listings, capped below 15% of the page, never adjacent — same rhythm
  // as /villas. Only under the default sort — price/rating sorts untouched.
  let entries = results.map((villa) => ({ villa, recommended: false }));
  if (!filters.sort || filters.sort === "featured") {
    const maxPicks = Math.floor(results.length / 7);
    const picks = results.filter((v) => v.featured).slice(0, maxPicks);
    if (picks.length > 0) {
      const pickSet = new Set(picks.map((v) => v.slug));
      const stream = results.filter((v) => !pickSet.has(v.slug));
      const woven: typeof entries = [];
      let pi = 0;
      stream.forEach((villa, i) => {
        woven.push({ villa, recommended: false });
        if ((i + 1) % 6 === 0 && pi < picks.length)
          woven.push({ villa: picks[pi++], recommended: true });
      });
      woven.push(...picks.slice(pi).map((villa) => ({ villa, recommended: false })));
      entries = woven;
    }
  }

  const amenities = getAllAmenities();
  const bounds = getPriceBounds();
  const user = await getCurrentUser();
  const wishlist = new Set(user?.wishlist ?? []);

  const page = Math.max(1, readNumber(sp.page) ?? 1);
  const totalPages = Math.max(1, Math.ceil(entries.length / LISTING_PAGE_SIZE));
  const pageEntries = entries.slice(
    (page - 1) * LISTING_PAGE_SIZE,
    page * LISTING_PAGE_SIZE,
  );

  const crumbs = [
    { label: "Home", href: "/" },
    { label: cityData.name, href: basePath },
  ];

  return (
    <div className="bg-[#FAF8F5]">
      <DestinationViewTracker stateSlug={state.slug} citySlug={cityData.slug} />
      <BreadcrumbJsonLd items={crumbs} />
      <ItemListJsonLd
        items={pageEntries.map(({ villa }) => ({
          name: villa.name,
          url: propertyPath(villa),
          image: villa.images[0]?.src,
        }))}
      />

      <div className="container-page !max-w-[1600px] py-8 lg:px-8 lg:py-12">
        <Breadcrumbs items={crumbs} />
        <h1 className="sr-only">
          Villas & Apartments in {cityData.name}, {state.name}
        </h1>

        <div className="mt-4 flex items-center justify-end gap-2">
          <MobileFiltersDrawer
            amenities={amenities}
            destinations={destinations}
            priceMin={bounds.min}
            priceMax={bounds.max}
            basePath={basePath}
            showLocationFilter={false}
          />
          <SortDropdown currentSort={filters.sort ?? "featured"} basePath={basePath} />
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[320px_1fr]">
          {/* Sidebar — hidden on mobile (replaced by drawer trigger above) */}
          <div className="hidden lg:sticky lg:top-32 lg:block lg:self-start">
            <VillaFiltersSidebar
              amenities={amenities}
              destinations={destinations}
              priceMin={bounds.min}
              priceMax={bounds.max}
              basePath={basePath}
              showLocationFilter={false}
            />
          </div>

          {/* Results */}
          <div>
            {entries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-card/60 p-12 text-center">
                <p className="font-display text-2xl">No villas match those filters.</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Try widening the price range or unchecking some amenities.
                </p>
              </div>
            ) : (
              <div className="grid gap-5">
                {pageEntries.map(({ villa, recommended }, idx) => (
                  <VillaListItem
                    key={villa.slug}
                    villa={villa}
                    loggedIn={!!user}
                    inWishlist={wishlist.has(villa.slug)}
                    index={idx}
                    recommended={recommended}
                  />
                ))}
              </div>
            )}
            <PaginationLinks
              basePath={basePath}
              searchParams={sp}
              page={page}
              totalPages={totalPages}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
