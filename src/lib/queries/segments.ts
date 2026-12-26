/**
 * Audience segments — DB resolution (Milestone 4). Predicate logic and the
 * segment catalogue live in segment-definitions.ts (pure, client-safe) —
 * this file is the DB-touching half: joining marketing_contacts with leads
 * and the existing (read-only) bookings/users tables.
 *
 * The consent gate (isOptedIn, then filtered to status='active') is applied
 * as the base query/filter here — structurally, not just logically,
 * unbypassable by any segment predicate. This is what guarantees "campaign
 * audiences respect consent" regardless of which segment runs.
 */
import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import type { LeadRow, MarketingContactRow } from "@/db/schema";
import {
  applySegmentPredicate,
  applyCustomFilter,
  type SegmentKey,
  type CustomFilter,
  type ContactContext,
} from "./segment-definitions";

export { SEGMENT_DEFINITIONS, type SegmentKey, type CustomFilter } from "./segment-definitions";

/** A booking in one of these states is a real stay, not an abandoned one. */
const REAL_BOOKING_STATUSES = ["CONFIRMED", "CHECKED_IN", "COMPLETED", "CHECKED_OUT"] as const;

/**
 * Resolves a segment against real data. Read-only against bookings/users —
 * no write, ever (Milestone 0 audit boundary).
 */
export async function resolveSegment(
  key: SegmentKey | "custom",
  customFilter?: CustomFilter,
): Promise<MarketingContactRow[]> {
  const db = getDb();

  const contacts = await db.query.marketingContacts.findMany({
    where: eq(schema.marketingContacts.isOptedIn, true),
  });
  const activeContacts = contacts.filter((c) => c.status === "active");
  if (activeContacts.length === 0) return [];

  const allLeads = await db.query.leads.findMany();
  const leadsByPhone = new Map<string, LeadRow[]>();
  for (const l of allLeads) {
    if (!l.phoneNormalized) continue;
    const list = leadsByPhone.get(l.phoneNormalized) ?? [];
    list.push(l);
    leadsByPhone.set(l.phoneNormalized, list);
  }

  const bookingRows = await db
    .select({ phoneNormalized: schema.users.phoneNormalized })
    .from(schema.bookings)
    .innerJoin(schema.users, eq(schema.bookings.guestId, schema.users.id))
    .where(inArray(schema.bookings.bookingStatus, [...REAL_BOOKING_STATUSES]));
  const bookingCountByPhone = new Map<string, number>();
  for (const row of bookingRows) {
    if (!row.phoneNormalized) continue;
    bookingCountByPhone.set(row.phoneNormalized, (bookingCountByPhone.get(row.phoneNormalized) ?? 0) + 1);
  }

  const contexts: ContactContext[] = activeContacts.map((contact) => ({
    contact,
    leads: leadsByPhone.get(contact.phoneNormalized) ?? [],
    bookingsCount: bookingCountByPhone.get(contact.phoneNormalized) ?? 0,
  }));

  const matching =
    key === "custom"
      ? contexts.filter((ctx) => applyCustomFilter(ctx, customFilter ?? {}))
      : contexts.filter((ctx) => applySegmentPredicate(key, ctx));

  return matching.map((ctx) => ctx.contact);
}
