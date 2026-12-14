import { describe, expect, it } from "vitest";
import { applyBps } from "../../db/schema/_shared";
import { computeAdminBookingPricing } from "./admin-pricing";

describe("computeAdminBookingPricing", () => {
  it("matches the spec's worked example exactly", () => {
    // ₹8,000/night × 3 nights = ₹24,000; −₹2,000 discount; +₹1,000 charges
    // = ₹23,000 taxable; 5% GST = ₹1,150; final = ₹24,150.
    const result = computeAdminBookingPricing({
      pricePerNightPaise: 800000,
      nights: 3,
      discountPaise: 200000,
      additionalChargesPaise: 100000,
      gstEnabled: true,
      gstRateBps: 500,
    });
    expect(result.accommodationAmountPaise).toBe(2400000);
    expect(result.taxableAmountPaise).toBe(2300000);
    expect(result.gstPaise).toBe(115000);
    expect(result.finalBookingAmountPaise).toBe(2415000);
    expect(result.taxSnapshot.rateBps).toBe(500);
  });

  it("GST disabled: no tax, final = taxable amount", () => {
    const result = computeAdminBookingPricing({
      pricePerNightPaise: 800000,
      nights: 3,
      discountPaise: 0,
      additionalChargesPaise: 0,
      gstEnabled: false,
      gstRateBps: 500, // ignored — gstEnabled false wins
    });
    expect(result.gstPaise).toBe(0);
    expect(result.finalBookingAmountPaise).toBe(result.taxableAmountPaise);
    expect(result.taxSnapshot.rateBps).toBe(0);
    expect(result.taxSnapshot.thresholdPaise).toBeNull();
  });

  it("GST at 18%", () => {
    const result = computeAdminBookingPricing({
      pricePerNightPaise: 1000000, // > ₹7,500/night threshold, but rate is admin-selected here
      nights: 1,
      discountPaise: 0,
      additionalChargesPaise: 0,
      gstEnabled: true,
      gstRateBps: 1800,
    });
    expect(result.gstPaise).toBe(180000);
    expect(result.finalBookingAmountPaise).toBe(1180000);
  });

  it("custom GST rate (not 5 or 18)", () => {
    const result = computeAdminBookingPricing({
      pricePerNightPaise: 500000,
      nights: 2,
      discountPaise: 0,
      additionalChargesPaise: 0,
      gstEnabled: true,
      gstRateBps: 1200, // 12%, a "custom" rate the admin typed in
    });
    expect(result.gstPaise).toBe(120000);
    expect(result.finalBookingAmountPaise).toBe(1120000);
  });

  it("zero nights is rejected", () => {
    expect(() =>
      computeAdminBookingPricing({
        pricePerNightPaise: 500000,
        nights: 0,
        discountPaise: 0,
        additionalChargesPaise: 0,
        gstEnabled: false,
        gstRateBps: 0,
      }),
    ).toThrow(/nights/);
  });

  it("negative discount is rejected", () => {
    expect(() =>
      computeAdminBookingPricing({
        pricePerNightPaise: 500000,
        nights: 1,
        discountPaise: -1,
        additionalChargesPaise: 0,
        gstEnabled: false,
        gstRateBps: 0,
      }),
    ).toThrow(/discountPaise/);
  });

  it("negative additional charges is rejected", () => {
    expect(() =>
      computeAdminBookingPricing({
        pricePerNightPaise: 500000,
        nights: 1,
        discountPaise: 0,
        additionalChargesPaise: -1,
        gstEnabled: false,
        gstRateBps: 0,
      }),
    ).toThrow(/additionalChargesPaise/);
  });

  it("discount exactly equal to accommodation amount is allowed (taxable = charges only)", () => {
    const result = computeAdminBookingPricing({
      pricePerNightPaise: 500000,
      nights: 1,
      discountPaise: 500000,
      additionalChargesPaise: 100000,
      gstEnabled: false,
      gstRateBps: 0,
    });
    expect(result.taxableAmountPaise).toBe(100000);
    expect(result.finalBookingAmountPaise).toBe(100000);
  });

  it("discount greater than accommodation amount is rejected", () => {
    expect(() =>
      computeAdminBookingPricing({
        pricePerNightPaise: 500000,
        nights: 1,
        discountPaise: 500001,
        additionalChargesPaise: 0,
        gstEnabled: false,
        gstRateBps: 0,
      }),
    ).toThrow(/discount/i);
  });

  it("empty/zero price per night produces a zero accommodation amount, not NaN", () => {
    const result = computeAdminBookingPricing({
      pricePerNightPaise: 0,
      nights: 3,
      discountPaise: 0,
      additionalChargesPaise: 0,
      gstEnabled: true,
      gstRateBps: 500,
    });
    expect(result.accommodationAmountPaise).toBe(0);
    expect(result.taxableAmountPaise).toBe(0);
    expect(result.gstPaise).toBe(0);
    expect(result.finalBookingAmountPaise).toBe(0);
    expect(Number.isFinite(result.finalBookingAmountPaise)).toBe(true);
  });

  it("GST rounding is delegated to the shared applyBps helper, not reimplemented", () => {
    // An odd taxable amount that doesn't divide evenly at this rate, so a
    // naive reimplementation (e.g. plain Math.round, or truncation) would be
    // likely to diverge from applyBps's half-up behavior.
    const taxablePaise = 333333;
    const rateBps = 1800;
    const result = computeAdminBookingPricing({
      pricePerNightPaise: taxablePaise,
      nights: 1,
      discountPaise: 0,
      additionalChargesPaise: 0,
      gstEnabled: true,
      gstRateBps: rateBps,
    });
    expect(result.gstPaise).toBe(applyBps(taxablePaise, rateBps));
  });
});
