import Link from "next/link";
import {
  extractAirbnbRoomId,
  fetchAvailabilityProperties,
  isAvailabilityDeskConfigured,
  normalizePropertyName,
} from "@/lib/data/availability-desk";
import { getVillas } from "@/lib/data/villas";
import { AvailabilitySearch } from "./availability-search";

export const metadata = { title: "Availability · Admin" };
export const dynamic = "force-dynamic";

export default async function AdminAvailabilityPage() {
  const configured = isAvailabilityDeskConfigured();
  const properties = configured ? await fetchAvailabilityProperties() : [];
  const propertyTypes = Array.from(new Set(properties.map((p) => p.property_type))).sort((a, b) => {
    const na = parseInt(a, 10);
    const nb = parseInt(b, 10);
    if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
    return a.localeCompare(b);
  });
  const locations = Array.from(
    new Set(properties.map((p) => p.location).filter((l): l is string => !!l)),
  ).sort((a, b) => a.localeCompare(b));

  // Match Availability Desk properties to their live earthystays.com page so
  // the results table can link out to the site, not just Airbnb. The two
  // naming schemes often disagree (nicknames, shortened titles), so match on
  // the Airbnb room id first — present on both sides — and fall back to the
  // exact property name.
  const websiteSlugByName: Record<string, string> = {};
  const websiteSlugByAirbnbRoomId: Record<string, string> = {};
  for (const v of getVillas()) {
    websiteSlugByName[normalizePropertyName(v.name)] = v.slug;
    for (const listing of v.externalListings ?? []) {
      const roomId = extractAirbnbRoomId(listing.url);
      if (roomId) websiteSlugByAirbnbRoomId[roomId] = v.slug;
    }
  }

  return (
    <div>
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="admin-page-title">Availability &amp; Pricing</h1>
          <p className="admin-subtitle mt-3 max-w-2xl">
            Search every Airbnb-listed property at once for live availability and pricing — pulled
            live from each listing, same data as the separate Availability Desk tool.
          </p>
        </div>
        <Link
          href="/admin/availability/properties"
          className="shrink-0 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
        >
          Manage Properties
        </Link>
      </header>

      {!configured ? (
        <div className="mt-8 rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          This section isn&apos;t configured yet. Set <code>AVAILABILITY_API_URL</code> and{" "}
          <code>AVAILABILITY_API_SECRET</code> in the environment to connect it to the Availability
          Desk app.
        </div>
      ) : (
        <AvailabilitySearch
          propertyTypes={propertyTypes}
          locations={locations}
          websiteSlugByName={websiteSlugByName}
          websiteSlugByAirbnbRoomId={websiteSlugByAirbnbRoomId}
        />
      )}
    </div>
  );
}
