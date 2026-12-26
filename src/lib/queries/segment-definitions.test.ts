import { describe, expect, it } from "vitest";
import { applySegmentPredicate, applyCustomFilter, type ContactContext } from "./segment-definitions";
import type { LeadRow, MarketingContactRow } from "@/db/schema";

function contact(overrides: Partial<MarketingContactRow> = {}): MarketingContactRow {
  return {
    id: "contact-1",
    phoneNormalized: "919876543210",
    name: "Priya",
    email: null,
    firstSeenSource: "whatsapp",
    isOptedIn: true,
    consentSource: null,
    consentAt: null,
    optOutAt: null,
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as unknown as MarketingContactRow;
}

function lead(overrides: Partial<LeadRow> = {}): LeadRow {
  return {
    id: "lead-1",
    leadNumber: "LEAD-20261226-000001",
    guestName: "Priya",
    phone: "9876543210",
    phoneNormalized: "919876543210",
    email: null,
    channel: "whatsapp",
    communicationAccountId: null,
    checkIn: null,
    checkOut: null,
    adultsCount: 2,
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

function ctx(overrides: Partial<ContactContext> = {}): ContactContext {
  return { contact: contact(), leads: [], bookingsCount: 0, ...overrides };
}

describe("applySegmentPredicate", () => {
  it("previous_guests requires at least one real booking", () => {
    expect(applySegmentPredicate("previous_guests", ctx({ bookingsCount: 0 }))).toBe(false);
    expect(applySegmentPredicate("previous_guests", ctx({ bookingsCount: 1 }))).toBe(true);
  });

  it("enquired_not_booked requires a lead and zero bookings", () => {
    expect(applySegmentPredicate("enquired_not_booked", ctx({ leads: [lead()], bookingsCount: 0 }))).toBe(true);
    expect(applySegmentPredicate("enquired_not_booked", ctx({ leads: [lead()], bookingsCount: 1 }))).toBe(false);
    expect(applySegmentPredicate("enquired_not_booked", ctx({ leads: [], bookingsCount: 0 }))).toBe(false);
  });

  it("luxury_villa_enquiries requires a high-budget lead", () => {
    expect(applySegmentPredicate("luxury_villa_enquiries", ctx({ leads: [lead({ budgetPerNightPaise: 1000000 })] }))).toBe(false);
    expect(applySegmentPredicate("luxury_villa_enquiries", ctx({ leads: [lead({ budgetPerNightPaise: 3500000 })] }))).toBe(true);
  });

  it("budget_travellers requires a low-budget lead", () => {
    expect(applySegmentPredicate("budget_travellers", ctx({ leads: [lead({ budgetPerNightPaise: 500000 })] }))).toBe(true);
    expect(applySegmentPredicate("budget_travellers", ctx({ leads: [lead({ budgetPerNightPaise: 2000000 })] }))).toBe(false);
  });

  it("private_pool_enquiries requires a matching lead", () => {
    expect(applySegmentPredicate("private_pool_enquiries", ctx({ leads: [lead({ privatePoolRequired: true })] }))).toBe(true);
    expect(applySegmentPredicate("private_pool_enquiries", ctx({ leads: [lead({ privatePoolRequired: false })] }))).toBe(false);
  });

  it("north/south Goa enquiries match the preferred location substring, case-insensitively", () => {
    expect(applySegmentPredicate("north_goa_enquiries", ctx({ leads: [lead({ preferredLocation: "North Goa, near Anjuna" })] }))).toBe(true);
    expect(applySegmentPredicate("north_goa_enquiries", ctx({ leads: [lead({ preferredLocation: "south goa" })] }))).toBe(false);
    expect(applySegmentPredicate("south_goa_enquiries", ctx({ leads: [lead({ preferredLocation: "South Goa" })] }))).toBe(true);
  });

  it("family_travellers requires children in the party", () => {
    expect(applySegmentPredicate("family_travellers", ctx({ leads: [lead({ childrenCount: 2 })] }))).toBe(true);
    expect(applySegmentPredicate("family_travellers", ctx({ leads: [lead({ childrenCount: 0 })] }))).toBe(false);
  });

  it("repeat_customers requires two or more bookings", () => {
    expect(applySegmentPredicate("repeat_customers", ctx({ bookingsCount: 1 }))).toBe(false);
    expect(applySegmentPredicate("repeat_customers", ctx({ bookingsCount: 2 }))).toBe(true);
  });

  it("all_opted_in matches everything passed to it (the consent gate lives in resolveSegment, not here)", () => {
    expect(applySegmentPredicate("all_opted_in", ctx())).toBe(true);
  });
});

describe("applyCustomFilter", () => {
  it("filters by location substring", () => {
    expect(applyCustomFilter(ctx({ leads: [lead({ preferredLocation: "Candolim" })] }), { location: "candolim" })).toBe(true);
    expect(applyCustomFilter(ctx({ leads: [lead({ preferredLocation: "Candolim" })] }), { location: "baga" })).toBe(false);
  });

  it("filters by budget range", () => {
    const c = ctx({ leads: [lead({ budgetPerNightPaise: 1500000 })] });
    expect(applyCustomFilter(c, { minBudgetRupees: 10000, maxBudgetRupees: 20000 })).toBe(true);
    expect(applyCustomFilter(c, { minBudgetRupees: 20000 })).toBe(false);
  });

  it("filters by channel", () => {
    expect(applyCustomFilter(ctx({ leads: [lead({ channel: "instagram" })] }), { channel: "instagram" })).toBe(true);
    expect(applyCustomFilter(ctx({ leads: [lead({ channel: "whatsapp" })] }), { channel: "instagram" })).toBe(false);
  });

  it("matches everything when no filter fields are set", () => {
    expect(applyCustomFilter(ctx({ leads: [lead()] }), {})).toBe(true);
  });
});
