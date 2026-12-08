"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { DeleteButton } from "./delete-button";
import type { AvailabilityProperty } from "@/lib/data/availability-desk";
import type { SiteListingMatch } from "@/lib/availability-site-match";

type Row = AvailabilityProperty & { siteListing: SiteListingMatch | null };

export function PropertiesTable({ properties }: { properties: Row[] }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return properties;
    return properties.filter((p) =>
      [p.name, p.code, p.property_type].some((field) => field.toLowerCase().includes(q))
    );
  }, [properties, query]);

  return (
    <div>
      <div className="mt-8 relative max-w-sm">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, code, or type (e.g. 2BHK)…"
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left font-medium">Name</th>
              <th className="px-4 py-3 text-left font-medium">Code</th>
              <th className="px-4 py-3 text-left font-medium">Type</th>
              <th className="px-4 py-3 text-left font-medium">Max Guests</th>
              <th className="px-4 py-3 text-left font-medium">Listing</th>
              <th className="px-4 py-3 text-left font-medium">Website</th>
              <th className="px-4 py-3 text-left font-medium">Status</th>
              <th className="px-4 py-3 text-left font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr key={p.id} className="border-t border-border">
                <td className="px-4 py-3 font-medium text-foreground">{p.name}</td>
                <td className="px-4 py-3 text-muted-foreground">{p.code}</td>
                <td className="px-4 py-3 text-muted-foreground">{p.property_type}</td>
                <td className="px-4 py-3 text-muted-foreground">{p.max_guests}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  {p.airbnb_url ? (
                    <a href={p.airbnb_url} target="_blank" rel="noopener noreferrer" className="text-[#5D7050] hover:underline">
                      View
                    </a>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {p.siteListing ? (
                    <Link
                      href={`/villas/${p.siteListing.slug}`}
                      target="_blank"
                      className="text-[#5D7050] hover:underline"
                      title={p.siteListing.name}
                    >
                      View listing
                    </Link>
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
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                  {properties.length === 0 ? (
                    <>
                      No properties yet.{" "}
                      <Link href="/admin/availability/properties/new" className="text-[#5D7050] hover:underline">
                        Add your first one
                      </Link>
                      .
                    </>
                  ) : (
                    "No properties match your search."
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
