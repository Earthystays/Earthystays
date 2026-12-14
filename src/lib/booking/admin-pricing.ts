/**
 * Admin Bookings UI — per-night pricing + optional GST. The ONE place this
 * math happens; createAdminBooking() calls this rather than recomputing
 * inline, so the create form's live preview and the server's authoritative
 * calculation can both be checked against the same test suite.
 *
 * Formula (matches the admin-facing spec exactly):
 *   Accommodation Amount = Price Per Night × Nights
 *   Taxable Amount        = Accommodation − Discount + Additional Charges
 *   GST Amount             = GST enabled ? Taxable Amount × Rate : 0
 *   Final Booking Amount   = Taxable Amount + GST Amount
 *
 * Security deposit is handled entirely OUTSIDE this function — it is never
 * part of accommodation, taxable amount, GST, or the final booking amount.
 *
 * The GST rate is an ADMIN-SELECTED value for this one booking (a dropdown:
 * 5% / 18% / custom), not auto-derived from accommodationRateBps() — that
 * existing threshold rule is only used to pick the UI's *default* selection
 * (see the create-booking-form), not to override what the admin picked.
 *
 * Rounding goes through the shared half-up paise helpers (applyBps) — never
 * reimplemented here — exactly like the dormant gateway flow's tax engine
 * (src/lib/finance/tax.ts), whose TaxSnapshot shape this reuses so the two
 * flows stay structurally comparable.
 */
import { applyBps } from "../../db/schema/_shared";
import { ACCOMMODATION_GST_THRESHOLD_PAISE, TAX_RULE_VERSION, type TaxSnapshot } from "../finance/tax";

export type AdminPricingInput = {
  pricePerNightPaise: number;
  nights: number;
  discountPaise: number;
  additionalChargesPaise: number;
  gstEnabled: boolean;
  /** Ignored (treated as 0) when gstEnabled is false. */
  gstRateBps: number;
};

export type AdminPricingResult = {
  accommodationAmountPaise: number;
  taxableAmountPaise: number;
  gstPaise: number;
  finalBookingAmountPaise: number;
  taxSnapshot: TaxSnapshot;
};

function assertNonNegativeInt(label: string, value: number): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer (paise), got ${value}`);
  }
}

export function computeAdminBookingPricing(
  input: AdminPricingInput,
  now: Date = new Date(),
): AdminPricingResult {
  assertNonNegativeInt("pricePerNightPaise", input.pricePerNightPaise);
  assertNonNegativeInt("discountPaise", input.discountPaise);
  assertNonNegativeInt("additionalChargesPaise", input.additionalChargesPaise);
  assertNonNegativeInt("gstRateBps", input.gstRateBps);
  if (!Number.isInteger(input.nights) || input.nights < 1) {
    throw new Error(`nights must be a positive integer, got ${input.nights}`);
  }

  const accommodationAmountPaise = input.pricePerNightPaise * input.nights;
  if (input.discountPaise > accommodationAmountPaise) {
    throw new Error("discount cannot exceed the accommodation amount");
  }

  // Guaranteed >= 0: discountPaise <= accommodationAmountPaise (just checked)
  // and additionalChargesPaise >= 0 (just checked above).
  const taxableAmountPaise =
    accommodationAmountPaise - input.discountPaise + input.additionalChargesPaise;

  const rateBps = input.gstEnabled ? input.gstRateBps : 0;
  const gstPaise = rateBps > 0 ? applyBps(taxableAmountPaise, rateBps) : 0;
  const finalBookingAmountPaise = taxableAmountPaise + gstPaise;

  const taxSnapshot: TaxSnapshot = {
    category: "accommodation",
    version: TAX_RULE_VERSION,
    rateBps,
    ruleId: null,
    thresholdPaise: input.gstEnabled ? ACCOMMODATION_GST_THRESHOLD_PAISE : null,
    perUnitPerDayPaise: input.pricePerNightPaise,
    taxableAmountPaise,
    gstPaise,
    pendingCaConfirmation: false,
    snapshotAt: now.toISOString(),
  };

  return { accommodationAmountPaise, taxableAmountPaise, gstPaise, finalBookingAmountPaise, taxSnapshot };
}
