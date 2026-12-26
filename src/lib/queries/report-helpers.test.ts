import { describe, expect, it } from "vitest";
import { bucketBudget, formatLostReason, hoursBetween, round1 } from "./report-helpers";

describe("bucketBudget", () => {
  it("buckets null/undefined as not_specified", () => {
    expect(bucketBudget(null)).toBe("not_specified");
    expect(bucketBudget(undefined)).toBe("not_specified");
  });

  it("buckets zero as under_5k", () => {
    expect(bucketBudget(0)).toBe("under_5k");
  });

  it("buckets exactly at each threshold into the higher bucket", () => {
    expect(bucketBudget(499_999)).toBe("under_5k"); // ₹4,999.99
    expect(bucketBudget(500_000)).toBe("5k_10k"); // ₹5,000
    expect(bucketBudget(1_000_000)).toBe("10k_20k"); // ₹10,000
    expect(bucketBudget(2_000_000)).toBe("20k_50k"); // ₹20,000
    expect(bucketBudget(5_000_000)).toBe("above_50k"); // ₹50,000
  });

  it("buckets a large value as above_50k", () => {
    expect(bucketBudget(10_000_000)).toBe("above_50k");
  });
});

describe("formatLostReason", () => {
  it("falls back to 'No reason given' for null/undefined/blank", () => {
    expect(formatLostReason(null)).toBe("No reason given");
    expect(formatLostReason(undefined)).toBe("No reason given");
    expect(formatLostReason("   ")).toBe("No reason given");
  });

  it("returns the trimmed note when present", () => {
    expect(formatLostReason("  Too expensive  ")).toBe("Too expensive");
  });
});

describe("hoursBetween", () => {
  it("computes the absolute difference in hours", () => {
    const a = new Date("2026-01-01T00:00:00Z");
    const b = new Date("2026-01-01T05:30:00Z");
    expect(hoursBetween(a, b)).toBeCloseTo(5.5, 5);
    expect(hoursBetween(b, a)).toBeCloseTo(5.5, 5); // order-independent
  });

  it("returns 0 for identical timestamps", () => {
    const a = new Date("2026-01-01T00:00:00Z");
    expect(hoursBetween(a, a)).toBe(0);
  });
});

describe("round1", () => {
  it("rounds to one decimal place", () => {
    expect(round1(33.333)).toBe(33.3);
    expect(round1(33.35)).toBe(33.4);
    expect(round1(0)).toBe(0);
  });
});
