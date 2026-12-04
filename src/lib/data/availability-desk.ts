/**
 * Server-side client for the separate Availability & Pricing Desk app
 * (availability.earthystays.com) — a standalone Next.js + SQLite app that
 * looks up live Airbnb pricing. This app calls it over HTTPS with a shared
 * secret (AVAILABILITY_API_SECRET), the same pattern used for the Earthy
 * Leads dashboard integration in src/app/api/inquiries/route.ts.
 */

export interface AvailabilityProperty {
  id: number;
  name: string;
  code: string;
  property_type: string;
  max_guests: number;
  host_name: string | null;
  location: string | null;
  airbnb_url: string | null;
  active: number;
}

export interface AvailabilitySearchResult {
  property: AvailabilityProperty;
  status: "available" | "unavailable" | "unknown";
  nights: number;
  nightlyPrice: number | null;
  totalPrice: number | null;
  currency: string;
  source: "live" | "manual" | "error";
  note: string | null;
}

export interface AvailabilitySearchParams {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  propertyTypes?: string[];
}

function config() {
  const url = process.env.AVAILABILITY_API_URL;
  const secret = process.env.AVAILABILITY_API_SECRET;
  if (!url || !secret) return null;
  return { url, secret };
}

export function isAvailabilityDeskConfigured(): boolean {
  return config() !== null;
}

export async function fetchAvailabilityProperties(): Promise<AvailabilityProperty[]> {
  const cfg = config();
  if (!cfg) return [];
  const res = await fetch(`${cfg.url}/api/service/properties`, {
    headers: { "x-service-secret": cfg.secret },
    cache: "no-store",
  });
  if (!res.ok) return [];
  const data = await res.json();
  return data.properties ?? [];
}

export async function searchAvailability(
  params: AvailabilitySearchParams
): Promise<{ results: AvailabilitySearchResult[]; nights: number } | { error: string }> {
  const cfg = config();
  if (!cfg) return { error: "Availability Desk integration is not configured (AVAILABILITY_API_URL/SECRET)." };

  try {
    const res = await fetch(`${cfg.url}/api/service/search`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-service-secret": cfg.secret,
      },
      body: JSON.stringify(params),
      cache: "no-store",
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      return { error: body.error || `Availability Desk responded with HTTP ${res.status}` };
    }
    return res.json();
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to reach the Availability Desk" };
  }
}
