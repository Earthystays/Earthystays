/**
 * Pure-function tests for property matching — no DB, no HTTP. Fixture villas
 * are partial (only the fields these functions actually read) and cast,
 * since there's no existing Villa fixture builder and the full type has many
 * unrelated required fields (tagline, houseRules, etc).
 */
import { describe, expect, it } from "vitest";
import {
  filterCandidateVillas,
  mergeAvailability,
  buildPropertySharingMessage,
  leadToMatchCriteria,
} from "./property-matching";
import type { Villa } from "@/lib/types";
import type { LeadRow } from "@/db/schema";

function villa(overrides: Partial<Villa>): Villa {
  return {
    slug: "test-villa",
    type: "villa",
    name: "Test Villa",
    destinationSlug: "goa",
    collections: [],
    bedrooms: 3,
    maxGuests: 6,
    bathrooms: 3,
    pricePerNight: 20000,
    rating: 4.5,
    reviewCount: 10,
    amenities: [],
    highlights: [],
    images: [],
    houseRules: [],
    locationNote: "",
    city: "North Goa",
    state: "Goa",
    ...overrides,
  } as unknown as Villa;
}

function lead(overrides: Partial<LeadRow>): LeadRow {
  return {
    id: "lead-1",
    leadNumber: "LEAD-20261226-000001",
    guestName: "Rahul Sharma",
    phone: "9876543210",
    phoneNormalized: "919876543210",
    email: null,
    channel: "whatsapp",
    communicationAccountId: null,
    checkIn: null,
    checkOut: null,
    adultsCount: null,
    childrenCount: null,
    budgetPerNightPaise: null,
    preferredLocation: null,
    propertyType: null,
    bedrooms: null,
    privatePoolRequired: false,
    petFriendly: false,
    specialRequirements: null,
    status: "NEW",
    assignedStaffId: null,
    internalNotes: null,
    bookingId: null,
    lastActivityAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as unknown as LeadRow;
}

describe("leadToMatchCriteria", () => {
  it("sums adults + children into minGuests", () => {
    const c = leadToMatchCriteria(lead({ adultsCount: 4, childrenCount: 2 }));
    expect(c.minGuests).toBe(6);
  });

  it("leaves minGuests undefined when the lead has no party size", () => {
    const c = leadToMatchCriteria(lead({ adultsCount: null, childrenCount: null }));
    expect(c.minGuests).toBeUndefined();
  });

  it("converts budget paise to rupees", () => {
    const c = leadToMatchCriteria(lead({ budgetPerNightPaise: 2000000 }));
    expect(c.budgetPerNightRupees).toBe(20000);
  });
});

describe("filterCandidateVillas", () => {
  const villas = [
    villa({ slug: "a", maxGuests: 4, bedrooms: 2, pricePerNight: 15000, amenities: [], city: "North Goa", rating: 4.2 }),
    villa({ slug: "b", maxGuests: 8, bedrooms: 4, pricePerNight: 30000, amenities: ["Private Pool"], city: "South Goa", rating: 4.8 }),
    villa({ slug: "c", maxGuests: 6, bedrooms: 3, pricePerNight: 20000, amenities: ["Private Pool"], city: "North Goa", rating: 4.5 }),
  ];

  it("filters by minimum guests and bedrooms", () => {
    const result = filterCandidateVillas(villas, { minGuests: 6, minBedrooms: 3 });
    expect(result.map((v) => v.slug)).toEqual(["b", "c"]);
  });

  it("filters by location substring (case-insensitive)", () => {
    const result = filterCandidateVillas(villas, { location: "north" });
    expect(result.map((v) => v.slug).sort()).toEqual(["a", "c"]);
  });

  it("falls back to ignoring the location filter when it would otherwise match nothing", () => {
    // e.g. a property name typed into the location field rather than an
    // actual place — every other criterion should still apply normally
    // instead of silently returning zero candidates.
    const result = filterCandidateVillas(villas, { location: "Private Pool Bungalow in Parra", privatePoolRequired: true });
    expect(result.map((v) => v.slug).sort()).toEqual(["b", "c"]);
  });

  it("requires the private pool amenity when privatePoolRequired is set", () => {
    const result = filterCandidateVillas(villas, { privatePoolRequired: true });
    expect(result.map((v) => v.slug).sort()).toEqual(["b", "c"]);
  });

  it("allows candidates up to 25% over budget, not just under it", () => {
    const result = filterCandidateVillas(villas, { budgetPerNightRupees: 16000 });
    // ceiling = 20000: a (15000) and c (20000) pass, b (30000) doesn't
    expect(result.map((v) => v.slug).sort()).toEqual(["a", "c"]);
  });

  it("sorts by rating descending", () => {
    const result = filterCandidateVillas(villas, {});
    expect(result.map((v) => v.slug)).toEqual(["b", "c", "a"]);
  });
});

describe("mergeAvailability", () => {
  it("marks a candidate unverified when there is no availability data", () => {
    const result = mergeAvailability([villa({ slug: "a" })], null, null);
    expect(result[0].liveVerified).toBe(false);
    expect(result[0].liveStatus).toBeUndefined();
  });

  it("attaches live status/price when the matcher finds this slug", () => {
    const availabilityResults = [
      {
        property: { id: 1, name: "Casa Azul", code: "ES-1", property_type: "villa", max_guests: 6, host_name: null, location: null, airbnb_url: null, active: 1 },
        status: "available" as const,
        nights: 3,
        nightlyPrice: 18000,
        totalPrice: 54000,
        currency: "INR",
        source: "live" as const,
        note: null,
      },
    ];
    const matcher = () => ({ slug: "a", name: "Casa Azul" });
    const result = mergeAvailability([villa({ slug: "a" })], availabilityResults, matcher);
    expect(result[0].liveVerified).toBe(true);
    expect(result[0].liveStatus).toBe("available");
    expect(result[0].liveNightlyPrice).toBe(18000);
  });

  it("does not mark unknown-status matches as verified", () => {
    const availabilityResults = [
      {
        property: { id: 1, name: "Casa Azul", code: "ES-1", property_type: "villa", max_guests: 6, host_name: null, location: null, airbnb_url: null, active: 1 },
        status: "unknown" as const,
        nights: 3,
        nightlyPrice: null,
        totalPrice: null,
        currency: "INR",
        source: "error" as const,
        note: "lookup failed",
      },
    ];
    const matcher = () => ({ slug: "a", name: "Casa Azul" });
    const result = mergeAvailability([villa({ slug: "a" })], availabilityResults, matcher);
    expect(result[0].liveVerified).toBe(false);
  });
});

describe("buildPropertySharingMessage", () => {
  it("shows live price when verified and lists the property URL", () => {
    const msg = buildPropertySharingMessage(lead({ guestName: "Priya" }), [
      {
        slug: "casa-azul",
        name: "Casa Azul",
        city: "North Goa",
        state: "Goa",
        bedrooms: 3,
        maxGuests: 6,
        hasPrivatePool: true,
        listPricePerNight: 20000,
        liveStatus: "available",
        liveNightlyPrice: 18500,
        liveTotalPrice: null,
        liveNote: null,
        liveVerified: true,
        propertyUrl: "/villas/casa-azul",
      },
    ]);
    expect(msg).toContain("Priya");
    expect(msg).toContain("Casa Azul");
    expect(msg).toContain("18,500");
    expect(msg).toContain("/villas/casa-azul");
  });

  it("never invents a price for an unverified candidate", () => {
    const msg = buildPropertySharingMessage(lead({ guestName: "Priya" }), [
      {
        slug: "casa-azul",
        name: "Casa Azul",
        bedrooms: 3,
        maxGuests: 6,
        hasPrivatePool: false,
        listPricePerNight: 20000,
        liveVerified: false,
        propertyUrl: "/villas/casa-azul",
      },
    ]);
    expect(msg).toContain("confirming live availability");
    expect(msg).toContain("from ₹20,000");
  });

  it("echoes the guest's own stay dates, nights and party size back to them", () => {
    const msg = buildPropertySharingMessage(
      lead({ guestName: "Priya", checkIn: "2027-01-15", checkOut: "2027-01-18", adultsCount: 3, childrenCount: 1 }),
      [
        {
          slug: "casa-azul",
          name: "Casa Azul",
          bedrooms: 3,
          maxGuests: 6,
          hasPrivatePool: false,
          listPricePerNight: 20000,
          liveVerified: false,
          propertyUrl: "/villas/casa-azul",
        },
      ],
    );
    expect(msg).toContain("15 Jan 2027");
    expect(msg).toContain("18 Jan 2027");
    expect(msg).toContain("3 nights");
    expect(msg).toContain("4 guests");
  });

  it("shows the total price alongside the nightly rate when the Availability Desk returns one", () => {
    const msg = buildPropertySharingMessage(lead({ guestName: "Priya" }), [
      {
        slug: "casa-azul",
        name: "Casa Azul",
        bedrooms: 3,
        maxGuests: 6,
        hasPrivatePool: false,
        listPricePerNight: 20000,
        liveStatus: "available",
        liveNightlyPrice: 18500,
        liveTotalPrice: 55500,
        liveNote: null,
        liveVerified: true,
        propertyUrl: "/villas/casa-azul",
      },
    ]);
    expect(msg).toContain("55,500 total");
  });

  it("says flexible dates when none are set, but still echoes the party size", () => {
    const msg = buildPropertySharingMessage(lead({ guestName: "Priya", adultsCount: 2 }), [
      {
        slug: "casa-azul",
        name: "Casa Azul",
        bedrooms: 3,
        maxGuests: 6,
        hasPrivatePool: false,
        listPricePerNight: 20000,
        liveVerified: false,
        propertyUrl: "/villas/casa-azul",
      },
    ]);
    expect(msg).toContain("flexible dates");
    expect(msg).toContain("2 guests");
  });

  it("inserts a custom opening note (e.g. a rendered Quick Reply) right after the stay summary", () => {
    const msg = buildPropertySharingMessage(
      lead({ guestName: "Priya", checkIn: "2027-01-15", checkOut: "2027-01-18" }),
      [
        {
          slug: "casa-azul",
          name: "Casa Azul",
          bedrooms: 3,
          maxGuests: 6,
          hasPrivatePool: false,
          listPricePerNight: 20000,
          liveVerified: false,
          propertyUrl: "/villas/casa-azul",
        },
      ],
      { customNote: "Thanks so much for reaching out — happy to help you find the perfect stay!" },
    );
    const stayIdx = msg.indexOf("Your stay:");
    const noteIdx = msg.indexOf("Thanks so much for reaching out");
    const optionsIdx = msg.indexOf("Here is 1 option");
    expect(stayIdx).toBeGreaterThan(-1);
    expect(noteIdx).toBeGreaterThan(stayIdx);
    expect(optionsIdx).toBeGreaterThan(noteIdx);
  });

  it("includes the uploaded PDF brochure link when one exists for the property", () => {
    const msg = buildPropertySharingMessage(lead({ guestName: "Priya" }), [
      {
        slug: "casa-azul",
        name: "Casa Azul",
        bedrooms: 3,
        maxGuests: 6,
        hasPrivatePool: false,
        listPricePerNight: 20000,
        liveVerified: false,
        propertyUrl: "/villas/casa-azul",
        brochureUrl: "/uploads/1766-casa-azul-brochure.pdf",
      },
    ]);
    expect(msg).toContain("Property brochure (PDF): https://earthystays.com/uploads/1766-casa-azul-brochure.pdf");
  });

  it("never invents a brochure link when none was uploaded", () => {
    const msg = buildPropertySharingMessage(lead({ guestName: "Priya" }), [
      {
        slug: "casa-azul",
        name: "Casa Azul",
        bedrooms: 3,
        maxGuests: 6,
        hasPrivatePool: false,
        listPricePerNight: 20000,
        liveVerified: false,
        propertyUrl: "/villas/casa-azul",
      },
    ]);
    expect(msg).not.toContain("brochure");
  });

  it("quotes the staff's own override price instead of the live or list price", () => {
    const msg = buildPropertySharingMessage(
      lead({ guestName: "Priya" }),
      [
        {
          slug: "casa-azul",
          name: "Casa Azul",
          bedrooms: 3,
          maxGuests: 6,
          hasPrivatePool: false,
          listPricePerNight: 20000,
          liveStatus: "available",
          liveNightlyPrice: 18500,
          liveTotalPrice: null,
          liveNote: null,
          liveVerified: true,
          propertyUrl: "/villas/casa-azul",
        },
      ],
      { priceOverrides: { "casa-azul": 22000 } },
    );
    expect(msg).toContain("₹22,000/night");
    expect(msg).toContain("available for your dates");
    expect(msg).not.toContain("18,500");
    expect(msg).not.toContain("20,000");
  });

  it("leaves properties without an override on their usual price", () => {
    const msg = buildPropertySharingMessage(
      lead({ guestName: "Priya" }),
      [
        {
          slug: "casa-azul",
          name: "Casa Azul",
          bedrooms: 3,
          maxGuests: 6,
          hasPrivatePool: false,
          listPricePerNight: 20000,
          liveVerified: false,
          propertyUrl: "/villas/casa-azul",
        },
      ],
      { priceOverrides: { "some-other-slug": 22000 } },
    );
    expect(msg).toContain("from ₹20,000");
  });
});
