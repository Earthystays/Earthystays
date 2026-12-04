import { fetchAvailabilityProperties, isAvailabilityDeskConfigured } from "@/lib/data/availability-desk";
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

  return (
    <div>
      <header>
        <h1 className="admin-page-title">Availability &amp; Pricing</h1>
        <p className="admin-subtitle mt-3 max-w-2xl">
          Search every Airbnb-listed property at once for live availability and pricing — pulled
          live from each listing, same data as the separate Availability Desk tool.
        </p>
      </header>

      {!configured ? (
        <div className="mt-8 rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          This section isn&apos;t configured yet. Set <code>AVAILABILITY_API_URL</code> and{" "}
          <code>AVAILABILITY_API_SECRET</code> in the environment to connect it to the Availability
          Desk app.
        </div>
      ) : (
        <AvailabilitySearch propertyTypes={propertyTypes} />
      )}
    </div>
  );
}
