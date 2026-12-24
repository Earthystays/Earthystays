import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { HeroSlider } from "@/components/hero-slider";
import { SearchBar } from "@/components/search-bar";
import { SectionHeader } from "@/components/section-header";
import { getAllDestinations, getAllCityDestinations } from "@/lib/data/locations";
import { getAllCollections } from "@/lib/data/collections";
import { getPublishedExperiences } from "@/lib/data/experiences";
import { CuratedExperiences } from "@/components/curated-experiences";
import { ScrollSlider } from "@/components/scroll-slider";
import { getCityCover } from "@/lib/data/location-covers";
import {
  getFeaturedVillas,
  getFeaturedApartments,
  getVillas,
  getVillasByCity,
  trimForCard,
} from "@/lib/data/villas";
import {
  RecentlyVisited,
  type RecentCandidate,
} from "@/components/recently-visited";
import { getFeaturedReviews } from "@/lib/data/reviews";
import { OrganizationJsonLd, WebSiteJsonLd } from "@/components/jsonld-organization";
import { LocationChipsFilter } from "@/components/location-chips-filter";
import { getBanners } from "@/lib/data/banners";
import { getCurrentUser } from "@/lib/session";
import { getDb } from "@/db/client";
import { AvailableOnStrip } from "@/components/available-on-strip";
import { WhyEarthyStays } from "@/components/why-earthy-stays";
import { BrandVideoSection } from "@/components/brand-video-section";
import { FeaturedDestinationsStrip } from "@/components/featured-destinations-strip";
import { getBrandVideo } from "@/lib/data/brand-video";
import { getViewScoresSync as getDestinationScoresSync } from "@/lib/data/destination-views";
import { getViewScoresSync as getCollectionScoresSync } from "@/lib/data/collection-views";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const featured = getFeaturedVillas();
  const featuredApartments = getFeaturedApartments();
  const slides = getBanners();
  // Minimal projection of every property — the client component matches
  // these against localStorage to render the "recently visited" carousel.
  const recentCandidates: RecentCandidate[] = getVillas().map((v) => ({
    slug: v.slug,
    type: (v.type ?? "villa") as "villa" | "apartment",
    name: v.name,
    image: v.images[0]?.src ?? "",
    imageAlt: v.images[0]?.alt ?? v.name,
    rating: v.rating,
    city: v.city,
    state: v.state,
    bedrooms: v.bedrooms,
    bathrooms: v.bathrooms,
    maxGuests: v.maxGuests,
  }));
  // slug → admin-assigned property code, so the hero search can also match
  // a property code (never displayed — see properties.code). Supplementary:
  // if the query fails, the homepage should still render rather than 500,
  // same fallback as the admin villas list's own property-metadata query.
  const codeBySlug = new Map<string, string | null>();
  const [user] = await Promise.all([
    getCurrentUser(),
    getDb()
      .query.properties.findMany({ columns: { slug: true, code: true } })
      .then((rows) => {
        for (const r of rows) codeBySlug.set(r.slug, r.code);
      })
      .catch((err) => {
        console.error("[homepage] failed to load property codes:", err);
      }),
  ]);
  const wishlist = new Set(user?.wishlist ?? []);

  const allVillas = getVillas();

  const destinationScores = getDestinationScoresSync();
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
        score: destinationScores[key] ?? 0,
      };
    })
    .filter((c) => c.count > 0)
    // Most-clicked destinations first; ties broken by property count,
    // then alphabetically.
    .sort(
      (a, b) =>
        b.score - a.score || b.count - a.count || a.name.localeCompare(b.name),
    );

  const collectionScores = getCollectionScoresSync();
  const collections = getAllCollections()
    .map((c) => ({
      ...c,
      count: allVillas.filter((v) => v.collections.includes(c.slug)).length,
      score: collectionScores[c.slug] ?? 0,
    }))
    // Most-clicked collections first; ties broken by property count,
    // then alphabetically.
    .sort(
      (a, b) =>
        b.score - a.score || b.count - a.count || a.name.localeCompare(b.name),
    );

  return (
    <div className="flex flex-col">
      {/* Organization + WebSite JSON-LD — helps Google understand the brand */}
      <OrganizationJsonLd />
      <WebSiteJsonLd />

      {/* Hero slider */}
      <HeroSlider slides={slides} />

      {/* Search bar — mobile sits below the hero; desktop overlaps the
          bottom edge of the hero (StayVista-style) for a tighter visual link. */}
      <div className="relative z-10 mt-6 sm:mt-8 lg:-mt-14 xl:-mt-20">
        <SearchBar
          destinations={getAllDestinations()}
          villas={allVillas.map((v) => ({
            slug: v.slug,
            name: v.name,
            city: v.city,
            state: v.state,
            stateSlug: v.destinationSlug,
            code: codeBySlug.get(v.slug),
          }))}
        />
      </div>

      {/* Destinations — compact strip, right under the search bar */}
      <section className="container-page !max-w-[88rem] py-6 sm:py-10">
        <SectionHeader
          eyebrow="Where to go"
          title="Locations"
          ctaLabel="All destinations"
          ctaHref="/locations"
        />
        {/* Always horizontal slider — compact cards (~40% of original size). */}
        <ScrollSlider className="mt-4 -mx-5 flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-pl-5 px-5 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-3">
          {destinations.map((d) => (
            <Link
              key={d.key}
              href={d.href}
              className="group relative aspect-[4/5] w-[28vw] shrink-0 snap-start overflow-hidden rounded-lg sm:w-[18vw] lg:w-[15%]"
            >
              <Image
                src={d.cover}
                alt={d.alt}
                fill
                sizes="(min-width: 1024px) 15vw, (min-width: 640px) 18vw, 28vw"
                className="object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-2.5 text-white sm:p-4">
                <h3 className="break-normal font-display text-sm leading-tight font-semibold sm:text-xl">
                  {d.name}
                </h3>
              </div>
            </Link>
          ))}
        </ScrollSlider>
      </section>

      {/* Best rated villas */}
      <section className="container-page !max-w-[88rem] py-12 sm:py-20">
        <SectionHeader
          eyebrow="Guest favourites"
          title="Best Rated Villas"
          ctaLabel="See all villas"
          ctaHref="/villas"
        />
        <LocationChipsFilter
          properties={featured.map(trimForCard)}
          allProperties={allVillas
            .filter((v) => (v.type ?? "villa") === "villa")
            .map(trimForCard)}
          loggedIn={!!user}
          wishlist={wishlist}
          kind="villa"
        />
      </section>

      {/* Best rated apartments — only rendered if any apartments are marked featured */}
      {featuredApartments.length > 0 && (
        <section className="container-page !max-w-[88rem] pb-12 sm:pb-20">
          <SectionHeader
            eyebrow="Guest favourites"
            title="Best Rated Apartments"
            ctaLabel="See all apartments"
            ctaHref="/apartments"
          />
          <LocationChipsFilter
            properties={featuredApartments.map(trimForCard)}
            allProperties={allVillas
              .filter((v) => v.type === "apartment")
              .map(trimForCard)}
            loggedIn={!!user}
            wishlist={wishlist}
            kind="apartment"
          />
        </section>
      )}

      {/* Collections — same slider treatment as Locations */}
      <section className="bg-secondary/40 py-20">
        <div className="container-page">
          <SectionHeader
            eyebrow="Browse by theme"
            title="Collections"
            ctaLabel="All collections"
            ctaHref="/collections"
          />
          <ScrollSlider className="mt-10 -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-pl-5 px-5 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-5">
            {collections.map((c) => (
              <Link
                key={c.slug}
                href={`/collections/${c.slug}`}
                className="group relative aspect-[4/5] w-[68vw] shrink-0 snap-start overflow-hidden rounded-xl sm:w-[44vw] lg:w-[calc((100%-2.5rem)/3)]"
              >
                <Image
                  src={c.image.src}
                  alt={c.image.alt}
                  fill
                  sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                  className="object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4 text-white sm:p-6">
                  <h3 className="font-display text-lg sm:text-2xl">{c.name}</h3>
                  <p className="mt-0.5 line-clamp-2 text-xs text-white/85 sm:mt-1 sm:text-sm">
                    {c.blurb}
                  </p>
                </div>
              </Link>
            ))}
          </ScrollSlider>
        </div>
      </section>

      {/* Curated Experiences — premium concierge offerings */}
      <CuratedExperiences
        experiences={[...getPublishedExperiences()].sort(
          (a, b) =>
            (b.featured ? 1 : 0) - (a.featured ? 1 : 0) ||
            (a.featuredOrder ?? 99) - (b.featuredOrder ?? 99),
        )}
      />

      {/* Recently visited (client-side, only renders if visitor has history) */}
      <RecentlyVisited candidates={recentCandidates} />

      {/* Trust strip — "Also available on" OTA logos */}
      <AvailableOnStrip />

      {/* Why Earthy Stays — trust cards, testimonials, founder story, CTA */}
      <WhyEarthyStays reviews={getFeaturedReviews(6)} />

      {/* Brand video — only renders when admin has set a URL in
          data/brand-video.json */}
      {(() => {
        const bv = getBrandVideo();
        if (!bv) return null;
        return <BrandVideoSection video={bv.video} title={bv.title} />;
      })()}

      {/* Featured destinations strip — slim, just above the footer */}
      <FeaturedDestinationsStrip
        destinations={destinations.map((d) => ({
          key: d.key,
          name: d.name,
          href: d.href,
        }))}
      />
    </div>
  );
}
