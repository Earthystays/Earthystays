/**
 * Pure, client-safe helpers for the Reports dashboard (Milestone 5, spec
 * Module Eleven). No DB import here — same pure/DB-split convention as
 * segment-definitions.ts, so these stay unit-testable without a database.
 */

export const BUDGET_BUCKETS = [
  "under_5k",
  "5k_10k",
  "10k_20k",
  "20k_50k",
  "above_50k",
  "not_specified",
] as const;
export type BudgetBucket = (typeof BUDGET_BUCKETS)[number];

export const BUDGET_BUCKET_LABEL: Record<BudgetBucket, string> = {
  under_5k: "Under ₹5,000",
  "5k_10k": "₹5,000 – ₹10,000",
  "10k_20k": "₹10,000 – ₹20,000",
  "20k_50k": "₹20,000 – ₹50,000",
  above_50k: "Above ₹50,000",
  not_specified: "Not specified",
};

/** Buckets a per-night budget (stored in paise) into one of the labeled
 *  ranges above. Null/undefined — budget wasn't collected on this enquiry. */
export function bucketBudget(paise: number | null | undefined): BudgetBucket {
  if (paise === null || paise === undefined) return "not_specified";
  const rupees = paise / 100;
  if (rupees < 5000) return "under_5k";
  if (rupees < 10000) return "5k_10k";
  if (rupees < 20000) return "10k_20k";
  if (rupees < 50000) return "20k_50k";
  return "above_50k";
}

/** A LOST status-change's `note` is optional staff input, never mandatory —
 *  falls back to an honest "No reason given" bucket rather than hiding rows
 *  that lack one. */
export function formatLostReason(note: string | null | undefined): string {
  const trimmed = note?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : "No reason given";
}

export function hoursBetween(a: Date, b: Date): number {
  return Math.abs(b.getTime() - a.getTime()) / 3_600_000;
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
