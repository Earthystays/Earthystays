/**
 * Add-Enquiry validation tests — Milestone 1. Pure, no database.
 */
import { describe, expect, it } from "vitest";
import {
  createLeadSchema,
  updateLeadStatusSchema,
  updateLeadCriteriaSchema,
  previewShareMessageSchema,
  shareSelectedPropertiesSchema,
} from "./validation";

describe("createLeadSchema", () => {
  const base = { guestName: "Rahul Sharma", phone: "+91 98765 43210", channel: "whatsapp" as const };

  it("accepts a minimal valid lead", () => {
    const result = createLeadSchema.safeParse(base);
    expect(result.success).toBe(true);
  });

  it("rejects a too-short name", () => {
    const result = createLeadSchema.safeParse({ ...base, guestName: "R" });
    expect(result.success).toBe(false);
  });

  it("rejects a too-short phone number", () => {
    const result = createLeadSchema.safeParse({ ...base, phone: "12345" });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown channel", () => {
    const result = createLeadSchema.safeParse({ ...base, channel: "carrier-pigeon" });
    expect(result.success).toBe(false);
  });

  it("accepts an empty-string email (form default) as absent", () => {
    const result = createLeadSchema.safeParse({ ...base, email: "" });
    expect(result.success).toBe(true);
  });

  it("rejects a malformed email", () => {
    const result = createLeadSchema.safeParse({ ...base, email: "not-an-email" });
    expect(result.success).toBe(false);
  });

  it("coerces numeric-looking string fields", () => {
    const result = createLeadSchema.safeParse({
      ...base,
      adultsCount: "4",
      bedrooms: "3",
      budgetPerNightRupees: "20000",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.adultsCount).toBe(4);
      expect(result.data.bedrooms).toBe(3);
      expect(result.data.budgetPerNightRupees).toBe(20000);
    }
  });
});

describe("updateLeadStatusSchema", () => {
  it("accepts a known status", () => {
    const result = updateLeadStatusSchema.safeParse({
      id: "123e4567-e89b-12d3-a456-426614174000",
      status: "FOLLOW_UP",
    });
    expect(result.success).toBe(true);
  });

  it("rejects an unknown status", () => {
    const result = updateLeadStatusSchema.safeParse({
      id: "123e4567-e89b-12d3-a456-426614174000",
      status: "ARCHIVED",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a non-uuid id", () => {
    const result = updateLeadStatusSchema.safeParse({ id: "not-a-uuid", status: "NEW" });
    expect(result.success).toBe(false);
  });
});

describe("updateLeadCriteriaSchema", () => {
  const id = "123e4567-e89b-12d3-a456-426614174000";

  it("accepts a partial update with just one field", () => {
    const result = updateLeadCriteriaSchema.safeParse({ id, budgetPerNightRupees: 25000 });
    expect(result.success).toBe(true);
  });

  it("accepts an update with no optional fields at all", () => {
    const result = updateLeadCriteriaSchema.safeParse({ id });
    expect(result.success).toBe(true);
  });

  it("rejects a non-uuid id", () => {
    const result = updateLeadCriteriaSchema.safeParse({ id: "not-a-uuid" });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown property type", () => {
    const result = updateLeadCriteriaSchema.safeParse({ id, propertyType: "treehouse" });
    expect(result.success).toBe(false);
  });

  it("accepts stay dates so staff can set/correct them to check live availability", () => {
    const result = updateLeadCriteriaSchema.safeParse({ id, checkIn: "2027-01-15", checkOut: "2027-01-18" });
    expect(result.success).toBe(true);
  });

  it("coerces numeric-looking string fields", () => {
    const result = updateLeadCriteriaSchema.safeParse({
      id,
      adultsCount: "6",
      bedrooms: "4",
      budgetPerNightRupees: "30000",
      privatePoolRequired: "true",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.adultsCount).toBe(6);
      expect(result.data.bedrooms).toBe(4);
      expect(result.data.budgetPerNightRupees).toBe(30000);
      expect(result.data.privatePoolRequired).toBe(true);
    }
  });
});

describe("previewShareMessageSchema / shareSelectedPropertiesSchema", () => {
  const leadId = "123e4567-e89b-12d3-a456-426614174000";

  it("accepts a preview request with an optional custom note", () => {
    const result = previewShareMessageSchema.safeParse({ leadId, slugs: ["casa-azul"], customNote: "Hi there!" });
    expect(result.success).toBe(true);
  });

  it("requires at least one slug", () => {
    const result = previewShareMessageSchema.safeParse({ leadId, slugs: [] });
    expect(result.success).toBe(false);
  });

  it("share schema accepts an already-rendered message to log verbatim", () => {
    const result = shareSelectedPropertiesSchema.safeParse({
      leadId,
      slugs: ["casa-azul"],
      message: "Hi Priya! Here's what I found…",
    });
    expect(result.success).toBe(true);
  });

  it("accepts per-property price overrides keyed by slug", () => {
    const result = previewShareMessageSchema.safeParse({
      leadId,
      slugs: ["casa-azul"],
      priceOverrides: { "casa-azul": "22000" },
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.priceOverrides?.["casa-azul"]).toBe(22000);
    }
  });

  it("rejects a negative price override", () => {
    const result = previewShareMessageSchema.safeParse({
      leadId,
      slugs: ["casa-azul"],
      priceOverrides: { "casa-azul": -500 },
    });
    expect(result.success).toBe(false);
  });

  it("share schema accepts an optional channel, set only for Open in WhatsApp", () => {
    const withChannel = shareSelectedPropertiesSchema.safeParse({ leadId, slugs: ["casa-azul"], channel: "whatsapp" });
    expect(withChannel.success).toBe(true);
    const withoutChannel = shareSelectedPropertiesSchema.safeParse({ leadId, slugs: ["casa-azul"] });
    expect(withoutChannel.success).toBe(true);
    if (withoutChannel.success) {
      expect(withoutChannel.data.channel).toBeUndefined();
    }
  });
});
