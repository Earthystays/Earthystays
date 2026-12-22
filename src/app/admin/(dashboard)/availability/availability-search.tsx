"use client";

import { useState } from "react";
import { DayPicker, type DateRange } from "react-day-picker";
import "react-day-picker/style.css";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  extractAirbnbRoomId,
  normalizePropertyName,
  type AvailabilitySearchResult,
} from "@/lib/data/availability-desk";

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}
function addDays(dateStr: string, days: number) {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function toISO(d: Date): string {
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}
function fromISO(s: string): Date | undefined {
  if (!s) return undefined;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function formatDisplay(s: string): string {
  const d = fromISO(s);
  if (!d) return "";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

// Locations are stored as "Neighborhood, Region" (e.g. "Candolim, North Goa").
// The region half is implied by context here, so dropping it keeps labels and
// the results table short — less to wrap, more room for the columns next to it.
function shortLocation(location: string): string {
  return location.split(",")[0].trim();
}

type SearchedStay = { checkIn: string; checkOut: string; adults: number; children: number };

// Open the Airbnb listing with the searched dates and guests, so it prices the same stay.
function listingHref(url: string, stay: SearchedStay | null): string {
  if (!stay) return url;
  try {
    const u = new URL(url);
    if (u.hostname === "www.elivaas.com" || u.hostname === "elivaas.com") {
      // Public Elivaas page: pass the stay, and drop any saved offer code so Elivaas
      // picks the best offer for this stay length (a stale bankOffer shows a higher price).
      u.searchParams.delete("bankOffer");
      // Elivaas can remember an old offer in the browser, so name the best Visa offer
      // for this stay length: stay 3+ nights pay for 2, or 50% off the 2nd night of 2.
      const nightCount = Math.round((Date.parse(stay.checkOut) - Date.parse(stay.checkIn)) / 86400000);
      if (nightCount >= 3) u.searchParams.set("bankOffer", "VISA2PLUS1");
      else if (nightCount === 2) u.searchParams.set("bankOffer", "VISASECOND50");
      u.searchParams.set("applyAutoBankOffer", "true");
      u.searchParams.set("checkin", stay.checkIn);
      u.searchParams.set("checkout", stay.checkOut);
      u.searchParams.set("adults", String(Math.max(1, stay.adults)));
      u.searchParams.set("children", String(stay.children));
      return u.toString();
    }
    if (!/(^|\.)airbnb\./.test(u.hostname)) return url;
    u.searchParams.set("check_in", stay.checkIn);
    u.searchParams.set("check_out", stay.checkOut);
    u.searchParams.set("adults", String(Math.max(1, stay.adults)));
    u.searchParams.set("children", String(stay.children));
    return u.toString();
  } catch {
    return url;
  }
}

// Label the OTA link by its actual host, since airbnb_url sometimes points to Elivaas.
function otaLabel(url: string): string {
  try {
    const host = new URL(url).hostname;
    if (/(^|\.)elivaas\.com$/.test(host)) return "Elivaas";
    return "Airbnb";
  } catch {
    return "Listing";
  }
}

const STATUS_STYLES: Record<AvailabilitySearchResult["status"], string> = {
  available: "bg-[#E4EAD9] text-[#5D7050]",
  unavailable: "bg-destructive/10 text-destructive",
  unknown: "bg-[#F3E6D8] text-[#B8742F]",
};
const STATUS_LABEL: Record<AvailabilitySearchResult["status"], string> = {
  available: "Available",
  unavailable: "Unavailable",
  unknown: "Needs manual check",
};
const SOURCE_LABEL: Record<AvailabilitySearchResult["source"], string> = {
  live: "Live",
  "live-price": "Live price (Elivaas)",
  manual: "Manual",
  error: "Manual (fallback)",
};

export function AvailabilitySearch({
  propertyTypes,
  locations,
  websiteSlugByName,
  websiteSlugByAirbnbRoomId,
}: {
  propertyTypes: string[];
  locations: string[];
  websiteSlugByName: Record<string, string>;
  websiteSlugByAirbnbRoomId: Record<string, string>;
}) {
  const [checkIn, setCheckIn] = useState(todayStr());
  const [checkOut, setCheckOut] = useState(addDays(todayStr(), 3));
  const [datesOpen, setDatesOpen] = useState(false);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  // North Goa is where almost all inventory sits, so it comes pre-selected —
  // staff narrow down (or widen out) from there rather than starting empty.
  const [selectedLocations, setSelectedLocations] = useState<string[]>(() =>
    locations.filter((l) => /north goa/i.test(l)),
  );
  const [locationMenuOpen, setLocationMenuOpen] = useState(false);
  const [results, setResults] = useState<AvailabilitySearchResult[] | null>(null);
  const [searched, setSearched] = useState<SearchedStay | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const dateStep: "checkin" | "checkout" | "done" = !checkIn ? "checkin" : !checkOut ? "checkout" : "done";

  const nights = (() => {
    const diff = (new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 86400000;
    return Number.isFinite(diff) && diff > 0 ? diff : 0;
  })();

  function toggleType(type: string) {
    setSelectedTypes((prev) => (prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]));
  }

  function toggleLocation(location: string) {
    setSelectedLocations((prev) => (prev.includes(location) ? prev.filter((l) => l !== location) : [...prev, location]));
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setResults(null);
    try {
      const res = await fetch("/api/admin/availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkIn, checkOut, adults, children,
          propertyTypes: selectedTypes,
          locations: selectedLocations,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed");
      setSearched({ checkIn, checkOut, adults, children });
      setResults(data.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  const range: DateRange = { from: fromISO(checkIn), to: fromISO(checkOut) };

  return (
    <div className="mt-8">
      <form
        onSubmit={handleSearch}
        className="rounded-2xl border border-border bg-card p-5 grid grid-cols-2 md:grid-cols-6 gap-4 items-end"
      >
        <div className="col-span-2 relative">
          <label className="block text-xs font-medium text-muted-foreground mb-1">Dates</label>
          <button
            type="button"
            onClick={() => setDatesOpen((v) => !v)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-left"
          >
            {checkIn && checkOut ? (
              <span>
                {formatDisplay(checkIn)} <span className="text-muted-foreground">→</span>{" "}
                {formatDisplay(checkOut)}
              </span>
            ) : checkIn ? (
              <span>
                {formatDisplay(checkIn)} <span className="text-muted-foreground">→ pick check-out</span>
              </span>
            ) : (
              <span className="text-muted-foreground">Select check-in and check-out</span>
            )}
          </button>
          {datesOpen && (
            <div className="absolute z-20 mt-1 bg-card border border-border rounded-xl shadow-xl p-4 w-fit">
              <p className="text-sm font-medium text-[#5D7050] mb-2">
                {dateStep === "checkin" && "Step 1: Select a check-in date"}
                {dateStep === "checkout" && "Step 2: Now select a check-out date"}
                {dateStep === "done" && "Dates selected — pick again to start over"}
              </p>
              <DayPicker
                mode="range"
                numberOfMonths={1}
                resetOnSelect
                selected={range}
                onSelect={(next) => {
                  if (!next) return;
                  setCheckIn(next.from ? toISO(next.from) : "");
                  setCheckOut(next.to ? toISO(next.to) : "");
                  if (next.from && next.to) setDatesOpen(false);
                }}
                disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }}
                classNames={{
                  day_button: "text-base",
                  caption_label: "text-lg font-semibold",
                }}
                style={
                  {
                    "--rdp-accent-color": "#5D7050",
                    "--rdp-day-width": "44px",
                    "--rdp-day-height": "44px",
                  } as React.CSSProperties
                }
              />
              <div className="flex justify-end mt-2">
                <Button type="button" size="sm" onClick={() => setDatesOpen(false)}>
                  Done
                </Button>
              </div>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">Adults</label>
          <Input type="number" min={1} value={adults} onChange={(e) => setAdults(Number(e.target.value))} />
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">Children</label>
          <Input type="number" min={0} value={children} onChange={(e) => setChildren(Number(e.target.value))} />
        </div>

        <div className="relative">
          <label className="block text-xs font-medium text-muted-foreground mb-1">Property type</label>
          <button
            type="button"
            onClick={() => setTypeMenuOpen((v) => !v)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-left flex items-center justify-between"
          >
            <span className="truncate">
              {selectedTypes.length === 0
                ? "No types selected"
                : selectedTypes.length === propertyTypes.length
                ? "All types"
                : selectedTypes.length <= 2
                ? selectedTypes.join(", ")
                : `${selectedTypes.length} types`}
            </span>
            <span className="text-muted-foreground ml-1">▾</span>
          </button>
          {typeMenuOpen && (
            <div className="absolute z-10 mt-1 w-48 bg-card border border-border rounded-md shadow-lg p-2">
              <div className="flex justify-between text-xs mb-2 px-1">
                <button type="button" onClick={() => setSelectedTypes(propertyTypes)} className="text-[#5D7050] hover:underline">
                  Select all
                </button>
                <button type="button" onClick={() => setSelectedTypes([])} className="text-muted-foreground hover:underline">
                  Clear
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto">
                {propertyTypes.map((t) => (
                  <label key={t} className="flex items-center gap-2 px-1 py-1 text-sm hover:bg-muted/50 rounded cursor-pointer">
                    <input type="checkbox" checked={selectedTypes.includes(t)} onChange={() => toggleType(t)} />
                    {t}
                  </label>
                ))}
              </div>
              <Button type="button" size="sm" className="w-full mt-2" onClick={() => setTypeMenuOpen(false)}>
                Done
              </Button>
            </div>
          )}
        </div>

        <div className="relative">
          <label className="block text-xs font-medium text-muted-foreground mb-1">Location</label>
          <button
            type="button"
            onClick={() => setLocationMenuOpen((v) => !v)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-left flex items-center justify-between"
          >
            <span className="truncate">
              {selectedLocations.length === 0
                ? "All locations"
                : selectedLocations.length === locations.length
                ? "All locations"
                : selectedLocations.length <= 2
                ? selectedLocations.map(shortLocation).join(", ")
                : `${selectedLocations.length} locations`}
            </span>
            <span className="text-muted-foreground ml-1">▾</span>
          </button>
          {locationMenuOpen && (
            <div className="absolute z-10 mt-1 w-56 bg-card border border-border rounded-md shadow-lg p-2">
              <div className="flex justify-between text-xs mb-2 px-1">
                <button type="button" onClick={() => setSelectedLocations(locations)} className="text-[#5D7050] hover:underline">
                  Select all
                </button>
                <button type="button" onClick={() => setSelectedLocations([])} className="text-muted-foreground hover:underline">
                  Clear
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto">
                {locations.map((l) => (
                  <label key={l} className="flex items-center gap-2 px-1 py-1 text-sm hover:bg-muted/50 rounded cursor-pointer">
                    <input type="checkbox" checked={selectedLocations.includes(l)} onChange={() => toggleLocation(l)} />
                    {shortLocation(l)}
                  </label>
                ))}
              </div>
              <Button type="button" size="sm" className="w-full mt-2" onClick={() => setLocationMenuOpen(false)}>
                Done
              </Button>
            </div>
          )}
        </div>

        <div className="col-span-2 md:col-span-6">
          <Button type="submit" disabled={loading || nights === 0 || selectedTypes.length === 0}>
            {loading ? "Searching…" : `Search (${nights} night${nights === 1 ? "" : "s"})`}
          </Button>
        </div>
      </form>

      {nights === 0 && (
        <p className="mt-3 text-sm text-[#B8742F]">Check-out date must be after check-in date.</p>
      )}
      {selectedTypes.length === 0 && (
        <p className="mt-3 text-sm text-[#B8742F]">Select at least one property type to enable search.</p>
      )}
      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

      {/* The grid wrapper (not just min-w-0 on the section) is load-bearing: it's
          what makes the section a grid ITEM, which is required for its min-w-0 +
          overflow-hidden to collapse its min-content contribution to the shared
          admin flex layout — without it, the 920px-wide table forces the whole
          page wider than the viewport. Same pattern the Bookings/Inquiries pages
          use for the same reason. */}
      {results && (
        <div className="mt-6 grid">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-sm">
              <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3 text-left font-medium">Property</th>
                  <th className="whitespace-nowrap px-4 py-3 text-left font-medium">Location</th>
                  <th className="whitespace-nowrap px-4 py-3 text-left font-medium">Code</th>
                  <th className="whitespace-nowrap px-4 py-3 text-left font-medium">Type</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Guests</th>
                  <th className="whitespace-nowrap px-4 py-3 text-left font-medium">Status</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Nightly</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Total</th>
                  <th className="whitespace-nowrap px-4 py-3 text-left font-medium">Source</th>
                  <th className="whitespace-nowrap px-4 py-3 text-left font-medium">Listings</th>
                </tr>
              </thead>
              <tbody>
                {results.length === 0 && (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-muted-foreground">
                      No properties match this guest count / property type.
                    </td>
                  </tr>
                )}
                {results.map((r) => {
                  const roomId = extractAirbnbRoomId(r.property.airbnb_url);
                  const websiteSlug =
                    (roomId && websiteSlugByAirbnbRoomId[roomId]) ||
                    websiteSlugByName[normalizePropertyName(r.property.name)];
                  return (
                    <tr key={r.property.id} className="border-t border-border align-top">
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">{r.property.name}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                        {r.property.location ? shortLocation(r.property.location) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{r.property.code}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{r.property.property_type}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-muted-foreground" data-numeric="true">
                        {r.property.max_guests}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[r.status]}`}>
                          {STATUS_LABEL[r.status]}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right" data-numeric="true">
                        {r.originalTotalPrice != null && (
                          <span className="block text-xs text-muted-foreground line-through">
                            ₹{Math.round(r.originalTotalPrice / r.nights).toLocaleString("en-IN")}
                          </span>
                        )}
                        {r.nightlyPrice != null ? `₹${Math.round(r.nightlyPrice).toLocaleString("en-IN")}` : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-foreground" data-numeric="true">
                        {r.originalTotalPrice != null && (
                          <span className="block text-xs font-normal text-muted-foreground line-through">
                            ₹{Math.round(r.originalTotalPrice).toLocaleString("en-IN")}
                          </span>
                        )}
                        {r.totalPrice != null ? `₹${r.totalPrice.toLocaleString("en-IN")}` : "—"}
                        {r.originalTotalPrice != null && (
                          <span className="block text-xs font-normal text-[#5D7050]">
                            {r.source === "live-price" ? "Visa offer applied" : "after Airbnb offer"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        <span className="whitespace-nowrap">{SOURCE_LABEL[r.source]}</span>
                        {r.note && <span className="mt-0.5 block max-w-[220px] text-[#B8742F]">{r.note}</span>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {r.property.airbnb_url && (
                            <a
                              href={listingHref(r.property.airbnb_url, searched)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="whitespace-nowrap rounded-full border border-[#5D7050]/30 bg-[#E4EAD9] px-2.5 py-1 text-xs font-medium text-[#5D7050] hover:bg-[#dbe5cd]"
                            >
                              {otaLabel(r.property.airbnb_url)} ↗
                            </a>
                          )}
                          {websiteSlug ? (
                            <a
                              href={`/villas/${websiteSlug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="whitespace-nowrap rounded-full border border-foreground/20 bg-foreground px-2.5 py-1 text-xs font-medium text-background hover:bg-foreground/90"
                            >
                              View on site ↗
                            </a>
                          ) : null}
                          {!r.property.airbnb_url && !websiteSlug && <span className="text-muted-foreground">—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        </div>
      )}
    </div>
  );
}
