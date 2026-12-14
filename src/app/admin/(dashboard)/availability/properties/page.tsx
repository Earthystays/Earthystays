import Link from "next/link";
import { fetchAvailabilityProperties } from "@/lib/data/availability-desk";
import { buildSiteListingMatcher } from "@/lib/availability-site-match";
import { PropertiesTable } from "./properties-table";

export const metadata = { title: "Properties · Availability · Admin" };
export const dynamic = "force-dynamic";

export default async function AvailabilityPropertiesPage() {
  const properties = await fetchAvailabilityProperties();
  const matchSiteListing = await buildSiteListingMatcher();
  const sorted = [...properties]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => ({ ...p, siteListing: matchSiteListing(p) }));

  return (
    <div>
      <header className="flex items-center justify-between">
        <div>
          <h1 className="admin-page-title">Availability Properties</h1>
          <p className="admin-subtitle mt-3">
            {sorted.length} propert{sorted.length === 1 ? "y" : "ies"} feeding the Availability search.
          </p>
        </div>
        <Link
          href="/admin/availability/properties/new"
          className="rounded-lg bg-[#5D7050] px-4 py-2 text-sm font-medium text-white hover:bg-[#4d5e42]"
        >
          + Add Property
        </Link>
      </header>

      <PropertiesTable properties={sorted} />
    </div>
  );
}
