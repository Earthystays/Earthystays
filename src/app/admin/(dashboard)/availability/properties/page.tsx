import Link from "next/link";
import { fetchAvailabilityProperties } from "@/lib/data/availability-desk";
import { DeleteButton } from "./delete-button";

export const metadata = { title: "Properties · Availability · Admin" };
export const dynamic = "force-dynamic";

export default async function AvailabilityPropertiesPage() {
  const properties = await fetchAvailabilityProperties();
  const sorted = [...properties].sort((a, b) => a.name.localeCompare(b.name));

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

      <div className="mt-8 overflow-hidden rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left font-medium">Name</th>
              <th className="px-4 py-3 text-left font-medium">Code</th>
              <th className="px-4 py-3 text-left font-medium">Type</th>
              <th className="px-4 py-3 text-left font-medium">Max Guests</th>
              <th className="px-4 py-3 text-left font-medium">Listing</th>
              <th className="px-4 py-3 text-left font-medium">Status</th>
              <th className="px-4 py-3 text-left font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((p) => (
              <tr key={p.id} className="border-t border-border">
                <td className="px-4 py-3 font-medium text-foreground">{p.name}</td>
                <td className="px-4 py-3 text-muted-foreground">{p.code}</td>
                <td className="px-4 py-3 text-muted-foreground">{p.property_type}</td>
                <td className="px-4 py-3 text-muted-foreground">{p.max_guests}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  {p.airbnb_url ? (
                    <a href={p.airbnb_url} target="_blank" rel="noopener noreferrer" className="text-[#5D7050] hover:underline">
                      {p.airbnb_url.includes("elivaas") ? "Elivaas" : "Airbnb"}
                    </a>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                      p.active ? "bg-[#E4EAD9] text-[#5D7050]" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {p.active ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <Link href={`/admin/availability/properties/${p.id}`} className="text-[#5D7050] hover:underline mr-4">
                    Manage
                  </Link>
                  <DeleteButton id={p.id} name={p.name} />
                </td>
              </tr>
            ))}
            {sorted.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  No properties yet.{" "}
                  <Link href="/admin/availability/properties/new" className="text-[#5D7050] hover:underline">
                    Add your first one
                  </Link>
                  .
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
