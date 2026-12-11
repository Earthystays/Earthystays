import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { destinations, getCityInState } from "@/lib/data/locations";
import { getVillasByCity } from "@/lib/data/villas";
import { VillaListItem } from "@/components/villa-list-item";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { BreadcrumbJsonLd } from "@/components/jsonld-breadcrumb";
import { getCurrentUser } from "@/lib/session";
import { DestinationViewTracker } from "@/components/destination-view-tracker";

type PageProps = { params: Promise<{ slug: string; city: string }> };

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

export default async function CityPage({ params }: PageProps) {
  const { slug, city } = await params;
  const found = getCityInState(slug, city);
  if (!found) notFound();
  const { state, city: cityData } = found;
  const villas = getVillasByCity(state.slug, cityData.slug);
  const user = await getCurrentUser();
  const wishlist = new Set(user?.wishlist ?? []);

  const crumbs = [
    { label: "Home", href: "/" },
    { label: cityData.name, href: `/locations/${state.slug}/${cityData.slug}` },
  ];

  return (
    <div className="bg-[#FAF8F5]">
      <DestinationViewTracker stateSlug={state.slug} citySlug={cityData.slug} />
      <BreadcrumbJsonLd items={crumbs} />

      <div className="container-page !max-w-[1600px] py-8 lg:px-8 lg:py-12">
        <Breadcrumbs items={crumbs} />

        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-terracotta">
              {state.name} · {state.region}
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl">
              {villas.length} {villas.length === 1 ? "stay" : "stays"} in {cityData.name}
            </h1>
          </div>
          <a
            href={`/locations/${state.slug}`}
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            ← Back to {state.name}
          </a>
        </div>

        {villas.length === 0 ? (
          <div className="mt-12 rounded-2xl border border-dashed border-border bg-card/60 p-12 text-center">
            <p className="font-display text-2xl">No villas in {cityData.name} yet.</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Add one through the admin dashboard to see it here.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-5">
            {villas.map((villa, idx) => (
              <VillaListItem
                key={villa.slug}
                villa={villa}
                loggedIn={!!user}
                inWishlist={wishlist.has(villa.slug)}
                index={idx}
                recommended={false}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
