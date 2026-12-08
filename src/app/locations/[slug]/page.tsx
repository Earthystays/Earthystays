import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { destinations, getStateBySlug } from "@/lib/data/locations";
import {
  searchVillas,
  getAllAmenities,
  getPriceBounds,
  type VillaFilters as Filters,
} from "@/lib/data/villas";
import { VillaListItem } from "@/components/villa-list-item";
import { VillaFiltersSidebar } from "@/components/villa-filters-sidebar";
import { MobileFiltersDrawer } from "@/components/mobile-filters-drawer";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { BreadcrumbJsonLd } from "@/components/jsonld-breadcrumb";
import { ItemListJsonLd } from "@/components/jsonld-item-list";
import { SortDropdown } from "@/components/sort-dropdown";
import { getCurrentUser } from "@/lib/session";
import { DestinationHub } from "@/components/destination-hub";
import { propertyPath } from "@/lib/property-url";
import { PaginationLinks, LISTING_PAGE_SIZE } from "@/components/pagination-links";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateStaticParams() {
  return destinations.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const dest = getStateBySlug(slug);
  if (!dest) return { title: "Not found" };
  return {
    // Keyword-led, state name up front. `dest.blurb` (~60 chars) is too
    // thin for a description — `dest.description` is the long-form brand
    // copy already written for this state, so no new content is invented.
    title: `${dest.name} Villas – Private Pools & Full Staff`,
    description: dest.description,
    alternates: { canonical: `/locations/${dest.slug}` },
  };
}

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

export default async function StatePage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const state = getStateBySlug(slug);
  if (!state) notFound();

  const sp = await searchParams;
  const filters: Filters = {
    state: state.slug,
    guests: readNumber(sp.guests),
    bedrooms: readNumber(sp.rooms),
    minPrice: readNumber(sp.minPrice),
    maxPrice: readNumber(sp.maxPrice),
    amenities: readStringArray(sp.amenity),
    sort: typeof sp.sort === "string" ? (sp.sort as Filters["sort"]) : undefined,
  };

  const villas = searchVillas(filters);
  const amenities = getAllAmenities();
  const bounds = getPriceBounds();
  const user = await getCurrentUser();
  const wishlist = new Set(user?.wishlist ?? []);

  // Page weight: this was the single worst offender in the Dec 2026 audit
  // (~1.1MB HTML / 128 images on /locations/goa) — every matching villa's
  // full card shipped in one response, regardless of state size.
  const page = Math.max(1, readNumber(sp.page) ?? 1);
  const totalPages = Math.max(1, Math.ceil(villas.length / LISTING_PAGE_SIZE));
  const pageVillas = villas.slice(
    (page - 1) * LISTING_PAGE_SIZE,
    page * LISTING_PAGE_SIZE,
  );

  const crumbs = [
    { label: "Home", href: "/" },
    { label: state.name, href: `/locations/${state.slug}` },
  ];

  return (
    <div className="bg-[#FAF8F5]">
    <div className="container-page !max-w-[1600px] py-8 lg:px-8 lg:py-12">
      <BreadcrumbJsonLd items={crumbs} />
      <ItemListJsonLd
        items={pageVillas.map((villa) => ({
          name: villa.name,
          url: propertyPath(villa),
          image: villa.images[0]?.src,
        }))}
      />
      <Breadcrumbs items={crumbs} />

      <header className="mt-6 max-w-2xl">
        <h1 className="font-display text-4xl sm:text-5xl">{state.name}</h1>
        {state.blurb && (
          <p className="mt-3 text-muted-foreground">{state.blurb}</p>
        )}
      </header>

      <div className="mt-8">
        <DestinationHub stateSlug={state.slug} stateName={state.name} />
      </div>

      <div className="mt-8 flex items-center justify-end gap-2">
        <MobileFiltersDrawer
          amenities={amenities}
          destinations={destinations}
          priceMin={bounds.min}
          priceMax={bounds.max}
        />
        <SortDropdown currentSort={filters.sort ?? "featured"} />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[320px_1fr]">
        <div className="hidden lg:sticky lg:top-32 lg:block lg:self-start">
          <VillaFiltersSidebar
            amenities={amenities}
            destinations={destinations}
            priceMin={bounds.min}
            priceMax={bounds.max}
          />
        </div>

        <div>
          {villas.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/60 p-12 text-center">
              <p className="font-display text-2xl">
                No stays in {state.name} match those filters.
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Try widening the price range or unchecking some amenities.
              </p>
            </div>
          ) : (
            <div className="grid gap-5">
              {pageVillas.map((villa, idx) => (
                <VillaListItem
                  key={villa.slug}
                  villa={villa}
                  loggedIn={!!user}
                  inWishlist={wishlist.has(villa.slug)}
                  index={idx}
                />
              ))}
            </div>
          )}
          <PaginationLinks
            basePath={`/locations/${state.slug}`}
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
