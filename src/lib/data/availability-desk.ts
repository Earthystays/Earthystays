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
  originalTotalPrice?: number | null;
  currency: string;
  source: "live" | "live-price" | "manual" | "error";
  note: string | null;
}

export interface AvailabilitySearchParams {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  propertyTypes?: string[];
  locations?: string[];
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
  // A network-level failure (Desk unreachable, DNS, timeout) throws before
  // `fetch` ever resolves to a response — unlike an HTTP error (caught by
  // the `!res.ok` check below), that would otherwise crash every page that
  // calls this (confirmed 2026-12-30: the query detail page now calls this
  // on every load, so a Desk outage would have taken down all of Queries,
  // not just the Availability page). Same "degrade to empty, never throw"
  // contract as serviceFetch()/searchAvailability() elsewhere in this file.
  let res: Response;
  try {
    res = await fetch(`${cfg.url}/api/service/properties`, {
      headers: { "x-service-secret": cfg.secret },
      cache: "no-store",
    });
  } catch {
    return [];
  }
  if (!res.ok) return [];
  const data = await res.json();
  return data.properties ?? [];
}

export interface AvailabilityPropertyInput {
  name: string;
  code: string;
  property_type: string;
  max_guests: number;
  host_name?: string | null;
  location?: string | null;
  airbnb_url?: string | null;
  active?: number;
}

type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function serviceFetch<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  const cfg = config();
  if (!cfg) return { ok: false, error: "Availability Desk integration is not configured (AVAILABILITY_API_URL/SECRET)." };

  try {
    const res = await fetch(`${cfg.url}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        "x-service-secret": cfg.secret,
        ...(init?.headers || {}),
      },
      cache: "no-store",
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: body.error || `Availability Desk responded with HTTP ${res.status}` };
    }
    return { ok: true, data: body as T };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to reach the Availability Desk" };
  }
}

export async function fetchAvailabilityProperty(
  id: number | string
): Promise<ApiResult<{ property: AvailabilityProperty }>> {
  return serviceFetch(`/api/service/properties/${id}`);
}

export async function createAvailabilityProperty(
  input: AvailabilityPropertyInput
): Promise<ApiResult<{ property: AvailabilityProperty }>> {
  return serviceFetch("/api/service/properties", { method: "POST", body: JSON.stringify(input) });
}

export async function updateAvailabilityProperty(
  id: number | string,
  input: AvailabilityPropertyInput
): Promise<ApiResult<{ property: AvailabilityProperty }>> {
  return serviceFetch(`/api/service/properties/${id}`, { method: "PUT", body: JSON.stringify(input) });
}

export async function deleteAvailabilityProperty(id: number | string): Promise<ApiResult<{ ok: true }>> {
  return serviceFetch(`/api/service/properties/${id}`, { method: "DELETE" });
}

export interface ManualAvailabilityInput {
  property_id: number;
  start_date: string;
  end_date: string;
  available: boolean;
  price?: number | null;
  currency?: string;
}

export async function setManualAvailability(
  input: ManualAvailabilityInput
): Promise<ApiResult<{ ok: true; datesUpdated: number }>> {
  return serviceFetch("/api/service/availability", { method: "POST", body: JSON.stringify(input) });
}

// The Desk does a live Airbnb lookup per request with no caching — under
// load (or when Airbnb itself is slow) this has been observed taking 40+
// seconds. This conservative 8s default exists for any caller that hasn't
// been reviewed against that reality (safest fallback); real callers should
// pick a value sized to how they actually wait:
//   - QUERY_DETAIL_SEARCH_TIMEOUT_MS below — a single lead's candidate set,
//     staff-triggered via a button with its own spinner, not blocking page
//     render (confirmed 2026-12-30 after the 8s default was found to make
//     almost every real search on a real lead time out).
//   - BULK_SEARCH_TIMEOUT_MS below — sized for the Desk's own request
//     batching (added 2026-12-28 after it got rate-limited by Airbnb for
//     searching too fast), which makes a full-portfolio search take ~20-25s
//     on its own.
const SEARCH_TIMEOUT_MS = 8000;
export const QUERY_DETAIL_SEARCH_TIMEOUT_MS = 30000;
export const BULK_SEARCH_TIMEOUT_MS = 45000;

export async function searchAvailability(
  params: AvailabilitySearchParams,
  timeoutMs: number = SEARCH_TIMEOUT_MS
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
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      return { error: body.error || `Availability Desk responded with HTTP ${res.status}` };
    }
    return res.json();
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") {
      return { error: `Availability Desk did not respond within ${timeoutMs / 1000}s` };
    }
    return { error: err instanceof Error ? err.message : "Failed to reach the Availability Desk" };
  }
}
