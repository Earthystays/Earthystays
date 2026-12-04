/**
 * Phase 1 inventory-hold configuration.
 *
 * A single, named constant rather than a value hard-coded at each call site.
 * Deliberately NOT the existing 15-minute HOLD_DURATION_MS (src/db/schema/
 * inventory-holds.ts) — that constant is for the future online-checkout flow
 * (Phase 2+, real gateway). Phase 1 payments are collected manually and can
 * take days, so admin-created bookings default to a much longer hold, which
 * admin can always override per booking at creation time or later via
 * "Extend hold" (see admin-service.ts extendHold()).
 */
export const PHASE1_DEFAULT_HOLD_HOURS = 72;

export function defaultHoldExpiresAt(from: Date = new Date()): Date {
  return new Date(from.getTime() + PHASE1_DEFAULT_HOLD_HOURS * 60 * 60 * 1000);
}
