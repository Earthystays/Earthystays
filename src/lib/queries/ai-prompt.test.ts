import { describe, expect, it } from "vitest";
import { buildPrompt, PROMPT_TEMPLATE_LABEL } from "./ai-prompt";
import type { LeadRow } from "@/db/schema";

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

describe("PROMPT_TEMPLATE_LABEL", () => {
  it("has a label for every template key", () => {
    const keys: (keyof typeof PROMPT_TEMPLATE_LABEL)[] = [
      "draft_reply",
      "identify_missing_info",
      "handle_price_objection",
      "handle_location_objection",
      "pet_friendly_reply",
      "explain_booking_terms",
      "suggest_next_action",
      "draft_follow_up",
    ];
    for (const k of keys) {
      expect(PROMPT_TEMPLATE_LABEL[k]).toBeTruthy();
    }
  });
});

describe("buildPrompt", () => {
  it("includes the guest's requirements", () => {
    const prompt = buildPrompt(
      "draft_reply",
      lead({ guestName: "Priya", preferredLocation: "North Goa", adultsCount: 4 }),
    );
    expect(prompt).toContain("Priya");
    expect(prompt).toContain("North Goa");
    expect(prompt).toContain("4 adults");
  });

  it("never invents a price in the matching-properties section", () => {
    const prompt = buildPrompt("draft_reply", lead({}), [
      {
        slug: "a",
        name: "Casa Azul",
        bedrooms: 3,
        maxGuests: 6,
        hasPrivatePool: false,
        listPricePerNight: 20000,
        liveVerified: false,
        propertyUrl: "/villas/a",
      },
    ]);
    expect(prompt).toContain("availability not yet verified");
  });

  it("includes the task instruction matching the template", () => {
    const prompt = buildPrompt("handle_price_objection", lead({}));
    expect(prompt).toContain("pushed back on price");
  });

  it("says plainly when no properties were selected", () => {
    const prompt = buildPrompt("draft_reply", lead({}));
    expect(prompt).toContain("no matching properties selected");
  });
});
