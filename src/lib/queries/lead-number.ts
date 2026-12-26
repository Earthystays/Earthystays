/**
 * Lead-number formatting. Milestone 1.
 *
 * Format: LEAD-YYYYMMDD-NNNNNN (e.g. LEAD-20261226-000001) — same shape as
 * src/lib/booking/booking-number.ts. The NNNNNN sequence value is supplied by
 * a PostgreSQL SEQUENCE (`lead_number_seq`) inside the insert transaction;
 * this module only formats, uniqueness comes from the sequence + the unique
 * index on leads.lead_number.
 */
export function formatLeadNumber(seq: number, now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `LEAD-${y}${m}${d}-${String(seq).padStart(6, "0")}`;
}

/** Validate the canonical lead-number shape. */
export function isLeadNumber(s: string): boolean {
  return /^LEAD-\d{8}-\d{6}$/.test(s);
}
