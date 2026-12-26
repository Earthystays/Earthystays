/**
 * Pure follow-up bucketing — Milestone 2. No database, no clock reads of its
 * own: callers pass `today` (see src/lib/booking/dashboard.ts todayIST()) so
 * this stays unit-testable and so every caller agrees on what "today" means.
 */
export type FollowUpBucket = "overdue" | "today" | "upcoming" | "completed";

export function bucketFollowUp(
  dueAt: string,
  isCompleted: boolean,
  today: string,
): FollowUpBucket {
  if (isCompleted) return "completed";
  if (dueAt < today) return "overdue";
  if (dueAt === today) return "today";
  return "upcoming";
}
