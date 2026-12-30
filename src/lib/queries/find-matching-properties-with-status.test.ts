/**
 * Tests for findMatchingPropertiesWithStatus()'s availabilityCheck status —
 * unlike property-matching.test.ts's pure-function tests, this one does real
 * I/O (getVillas, searchAvailability, buildSiteListingMatcher), so those
 * three are mocked rather than exercised for real. Covers the four
 * situations the UI now needs to tell apart: no dates set, the Availability
 * Desk not configured, the Desk configured but erroring, and a healthy
 * verified result — see property-matching.ts's own header comment on the
 * "stop discarding this" fix this type exists for.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const getVillas = vi.fn();
const isAvailabilityDeskConfigured = vi.fn();
const searchAvailability = vi.fn();
const buildSiteListingMatcher = vi.fn();

vi.mock("@/lib/data/villas", () => ({ getVillas: (...args: unknown[]) => getVillas(...args) }));
vi.mock("@/lib/data/availability-desk", () => ({
  isAvailabilityDeskConfigured: (...args: unknown[]) => isAvailabilityDeskConfigured(...args),
  searchAvailability: (...args: unknown[]) => searchAvailability(...args),
}));
vi.mock("@/lib/availability-site-match", () => ({
  buildSiteListingMatcher: (...args: unknown[]) => buildSiteListingMatcher(...args),
}));

const { findMatchingPropertiesWithStatus, getInstantMatches } = await import("./property-matching");

beforeEach(() => {
  vi.clearAllMocks();
});

function villa(overrides: Record<string, unknown> = {}) {
  return {
    slug: "casa-azul",
    name: "Casa Azul",
    type: "villa",
    bedrooms: 3,
    maxGuests: 6,
    bathrooms: 3,
    pricePerNight: 20000,
    rating: 4.5,
    amenities: [],
    images: [],
    city: "North Goa",
    state: "Goa",
    ...overrides,
  };
}

function lead(overrides: Record<string, unknown> = {}) {
  return {
    id: "lead-1",
    guestName: "Test Guest",
    checkIn: null,
    checkOut: null,
    adultsCount: 2,
    childrenCount: 0,
    propertyType: null,
    preferredLocation: null,
    bedrooms: null,
    budgetPerNightPaise: null,
    privatePoolRequired: false,
    ...overrides,
  };
}

describe("findMatchingPropertiesWithStatus", () => {
  it("reports \"no_dates\" when the lead has no check-in/check-out, without calling the Desk at all", async () => {
    getVillas.mockReturnValue([villa()]);
    const result = await findMatchingPropertiesWithStatus(lead() as never);
    expect(result.availabilityCheck).toBe("no_dates");
    expect(result.matches).toHaveLength(1);
    expect(result.matches[0].liveVerified).toBe(false);
    expect(searchAvailability).not.toHaveBeenCalled();
  });

  it("reports \"not_configured\" when dates are set but the Desk has no env vars configured", async () => {
    getVillas.mockReturnValue([villa()]);
    isAvailabilityDeskConfigured.mockReturnValue(false);
    const result = await findMatchingPropertiesWithStatus(
      lead({ checkIn: "2027-01-10", checkOut: "2027-01-13" }) as never,
    );
    expect(result.availabilityCheck).toBe("not_configured");
    expect(result.matches[0].liveVerified).toBe(false);
    expect(searchAvailability).not.toHaveBeenCalled();
  });

  it("reports \"error\" when the Desk is configured but the search call itself fails", async () => {
    getVillas.mockReturnValue([villa()]);
    isAvailabilityDeskConfigured.mockReturnValue(true);
    searchAvailability.mockResolvedValue({ error: "upstream timeout" });
    const result = await findMatchingPropertiesWithStatus(
      lead({ checkIn: "2027-01-10", checkOut: "2027-01-13" }) as never,
    );
    expect(result.availabilityCheck).toBe("error");
    expect(result.matches[0].liveVerified).toBe(false);
  });

  it("reports \"ok\" and verified pricing when the Desk call succeeds", async () => {
    getVillas.mockReturnValue([villa()]);
    isAvailabilityDeskConfigured.mockReturnValue(true);
    searchAvailability.mockResolvedValue({
      nights: 3,
      results: [
        {
          property: { id: 1, name: "Casa Azul", code: "ES-1", property_type: "villa", max_guests: 6, host_name: null, location: null, airbnb_url: null, active: 1 },
          status: "available",
          nights: 3,
          nightlyPrice: 18000,
          totalPrice: 54000,
          currency: "INR",
          source: "live",
          note: null,
        },
      ],
    });
    buildSiteListingMatcher.mockResolvedValue(() => ({ slug: "casa-azul", name: "Casa Azul" }));

    const result = await findMatchingPropertiesWithStatus(
      lead({ checkIn: "2027-01-10", checkOut: "2027-01-13" }) as never,
    );
    expect(result.availabilityCheck).toBe("ok");
    expect(result.matches[0].liveVerified).toBe(true);
    expect(result.matches[0].liveNightlyPrice).toBe(18000);
  });

  it("forwards a custom timeoutMs through to searchAvailability", async () => {
    getVillas.mockReturnValue([villa()]);
    isAvailabilityDeskConfigured.mockReturnValue(true);
    searchAvailability.mockResolvedValue({ error: "upstream timeout" });

    await findMatchingPropertiesWithStatus(
      lead({ checkIn: "2027-01-10", checkOut: "2027-01-13" }) as never,
      30000,
    );

    expect(searchAvailability).toHaveBeenCalledWith(expect.objectContaining({ checkIn: "2027-01-10" }), 30000);
  });

  it("passes undefined through to searchAvailability's own default when no timeoutMs is given", async () => {
    getVillas.mockReturnValue([villa()]);
    isAvailabilityDeskConfigured.mockReturnValue(true);
    searchAvailability.mockResolvedValue({ error: "upstream timeout" });

    await findMatchingPropertiesWithStatus(lead({ checkIn: "2027-01-10", checkOut: "2027-01-13" }) as never);

    expect(searchAvailability).toHaveBeenCalledWith(expect.objectContaining({ checkIn: "2027-01-10" }), undefined);
  });
});

describe("getInstantMatches", () => {
  it("reports \"no_dates\" without touching isAvailabilityDeskConfigured, for the instant page-load render", () => {
    getVillas.mockReturnValue([villa()]);
    const result = getInstantMatches(lead() as never);
    expect(result.availabilityCheck).toBe("no_dates");
    expect(result.matches[0].liveVerified).toBe(false);
    expect(isAvailabilityDeskConfigured).not.toHaveBeenCalled();
  });

  it("reports \"not_configured\" when dates are set but the Desk has no env vars configured", () => {
    getVillas.mockReturnValue([villa()]);
    isAvailabilityDeskConfigured.mockReturnValue(false);
    const result = getInstantMatches(lead({ checkIn: "2027-01-10", checkOut: "2027-01-13" }) as never);
    expect(result.availabilityCheck).toBe("not_configured");
  });

  it("reports \"not_checked\" when dates are set and the Desk is configured, without ever calling searchAvailability", () => {
    getVillas.mockReturnValue([villa()]);
    isAvailabilityDeskConfigured.mockReturnValue(true);
    const result = getInstantMatches(lead({ checkIn: "2027-01-10", checkOut: "2027-01-13" }) as never);
    expect(result.availabilityCheck).toBe("not_checked");
    expect(result.matches[0].liveVerified).toBe(false);
    expect(searchAvailability).not.toHaveBeenCalled();
  });
});
