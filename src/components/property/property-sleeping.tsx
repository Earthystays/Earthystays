import { Bath, BedDouble } from "lucide-react";
import type { BedroomDetail } from "@/lib/types";

/**
 * Sleeping arrangement for whole-property listings (villas & apartments).
 *
 * Communicates sleeping capacity, not photographs — Explore the Spaces
 * already shows bedroom photos, so this section never repeats them. When a
 * property has no `bedroomDetails` configured, it falls back to the total
 * bedroom/bathroom counts only; it never invents a bed type.
 *
 * Hotels and hostels do not use this — their `units[]` carry a real
 * `bedConfiguration` and render through HotelRooms / DormsSection instead.
 */
export function PropertySleeping({
  bedrooms,
  bathrooms,
  bedroomDetails,
}: {
  bedrooms: number;
  bathrooms: number;
  bedroomDetails?: BedroomDetail[];
}) {
  if (bedrooms <= 0) return null;

  const details = bedroomDetails ?? [];

  return (
    <div className="grid gap-5">
      <p className="text-sm text-muted-foreground">
        {bedrooms} {bedrooms === 1 ? "bedroom" : "bedrooms"}
        {bathrooms > 0 && (
          <>
            {" · "}
            {bathrooms} {bathrooms === 1 ? "bathroom" : "bathrooms"}
          </>
        )}
      </p>

      {details.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {details.map((d, i) => (
            <li
              key={i}
              className="rounded-xl border border-border/60 bg-muted/30 px-4 py-3.5"
            >
              <p className="text-sm font-semibold text-foreground">{d.label}</p>
              <div className="mt-2 space-y-1.5">
                {d.bedType && (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <BedDouble className="h-4 w-4 text-terracotta" strokeWidth={1.5} />
                    {d.bedType}
                  </p>
                )}
                {d.ensuite && (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Bath className="h-4 w-4 text-terracotta" strokeWidth={1.5} />
                    Attached bathroom
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Bedroom-by-bedroom details aren&apos;t listed for this property yet —
          ask us about the layout and bed configuration when you inquire.
        </p>
      )}
    </div>
  );
}
