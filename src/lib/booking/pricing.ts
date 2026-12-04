/**
 * Phase 1 booking pricing — Host Net Rate + Earthy Stays Markup.
 *
 * NOT a commission model. No percentage, no rate resolution, no commission
 * calculation anywhere in this file. Admin enters the actual, agreed figures
 * for THIS booking; nothing here derives a price from a property's generic
 * base rate. These values are snapshotted once, at booking creation, onto
 * the bookings row (host_net_rate_paise / earthy_markup_paise /
 * guest_price_paise) and never recalculated later.
 *
 * UI terminology (never "Commission"):
 *   Host Net Rate | Earthy Stays Markup | Guest Price | GST | Guest Total
 */
import { applyBps } from "../../db/schema/_shared";
import {
  ACCOMMODATION_GST_THRESHOLD_PAISE,
  TAX_RULE_VERSION,
  accommodationRateBps,
  type TaxSnapshot,
} from "../finance/tax";

export type PartnerHostPricingInput = {
  mode: "host_net_plus_markup";
  /** The actual rate agreed with this host for this stay, in paise. */
  hostNetRatePaise: number;
  /** The actual markup agreed for this booking, in paise. */
  earthyMarkupPaise: number;
};

export type ManagedPropertyPricingInput = {
  mode: "direct_price";
  /** The actual price agreed with the guest for this stay, in paise. */
  guestPricePaise: number;
};

export type PricingInput = PartnerHostPricingInput | ManagedPropertyPricingInput;

export type BookingPricing = {
  pricingEntryMode: PricingInput["mode"];
  hostNetRatePaise: number | null;
  earthyMarkupPaise: number | null;
  guestPricePaise: number;
  gstRateBps: number;
  taxSnapshot: TaxSnapshot;
  guestTotalPaise: number;
};

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer (paise), got ${value}`);
  }
}

/**
 * Compute a booking's pricing snapshot for either Phase 1 entry mode. GST is
 * applied on top of Guest Price via the existing, unmodified 5%/18% GST
 * threshold logic in finance/tax.ts — Phase 1 doesn't touch tax rules, only
 * how Guest Price itself is arrived at.
 *
 * `nights` is required (not defaulted) because the GST threshold is defined
 * PER UNIT PER NIGHT (₹7,500), and Phase 1's Guest Price is a total-for-the-
 * stay figure, not a nightly rate — the threshold check divides back down to
 * a nightly figure rather than misreading the whole-stay total against a
 * per-night threshold.
 */
export function computeBookingPricing(
  input: PricingInput,
  nights: number,
  now: Date = new Date(),
): BookingPricing {
  if (!Number.isInteger(nights) || nights < 1) {
    throw new Error(`nights must be a positive integer, got ${nights}`);
  }

  let guestPricePaise: number;
  let hostNetRatePaise: number | null = null;
  let earthyMarkupPaise: number | null = null;

  if (input.mode === "host_net_plus_markup") {
    assertNonNegativeInteger(input.hostNetRatePaise, "Host Net Rate");
    assertNonNegativeInteger(input.earthyMarkupPaise, "Earthy Stays Markup");
    hostNetRatePaise = input.hostNetRatePaise;
    earthyMarkupPaise = input.earthyMarkupPaise;
    guestPricePaise = hostNetRatePaise + earthyMarkupPaise;
  } else {
    assertNonNegativeInteger(input.guestPricePaise, "Guest Price");
    guestPricePaise = input.guestPricePaise;
  }

  // Effective per-night rate for the 5%/18% threshold check only — the tax
  // itself is applied to the full guestPricePaise, not this derived figure.
  const impliedNightlyPaise = guestPricePaise / nights;
  const rateBps = accommodationRateBps(impliedNightlyPaise);
  const gstPaise = applyBps(guestPricePaise, rateBps);
  const tax: TaxSnapshot = {
    category: "accommodation",
    version: TAX_RULE_VERSION,
    rateBps,
    ruleId: null,
    thresholdPaise: ACCOMMODATION_GST_THRESHOLD_PAISE,
    perUnitPerDayPaise: impliedNightlyPaise,
    taxableAmountPaise: guestPricePaise,
    gstPaise,
    pendingCaConfirmation: false,
    snapshotAt: now.toISOString(),
  };

  return {
    pricingEntryMode: input.mode,
    hostNetRatePaise,
    earthyMarkupPaise,
    guestPricePaise,
    gstRateBps: tax.rateBps,
    taxSnapshot: tax,
    guestTotalPaise: guestPricePaise + tax.gstPaise,
  };
}

/** Gross Margin — Phase 1 stops here. Net Margin needs a real gateway fee
 *  (no gateway in Phase 1) and belongs with the ledger work, out of scope. */
export function grossMarginPaise(pricing: BookingPricing): number | null {
  if (pricing.pricingEntryMode !== "host_net_plus_markup") return null;
  return pricing.earthyMarkupPaise; // guestPrice - hostNetRate === earthyMarkup, no Phase 1 discounts
}
