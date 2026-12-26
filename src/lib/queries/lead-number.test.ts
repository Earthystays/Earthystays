/**
 * Lead-number formatting tests — Milestone 1. Pure, no database — mirrors
 * src/lib/booking/booking-number.ts's own test coverage shape.
 */
import { describe, expect, it } from "vitest";
import { formatLeadNumber, isLeadNumber } from "./lead-number";

describe("formatLeadNumber", () => {
  it("formats as LEAD-YYYYMMDD-NNNNNN using UTC date parts", () => {
    const d = new Date("2026-12-26T23:30:00.000Z");
    expect(formatLeadNumber(1, d)).toBe("LEAD-20261226-000001");
  });

  it("pads the sequence to 6 digits", () => {
    const d = new Date("2026-01-05T00:00:00.000Z");
    expect(formatLeadNumber(42, d)).toBe("LEAD-20260105-000042");
  });

  it("does not truncate a sequence longer than 6 digits", () => {
    const d = new Date("2026-01-05T00:00:00.000Z");
    expect(formatLeadNumber(1234567, d)).toBe("LEAD-20260105-1234567");
  });
});

describe("isLeadNumber", () => {
  it("accepts the canonical shape", () => {
    expect(isLeadNumber("LEAD-20261226-000001")).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isLeadNumber("ES-20261226-000001")).toBe(false);
    expect(isLeadNumber("LEAD-2026122-000001")).toBe(false);
    expect(isLeadNumber("lead-20261226-000001")).toBe(false);
    expect(isLeadNumber("")).toBe(false);
  });
});
