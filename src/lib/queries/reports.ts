/**
 * Enquiry & campaign reporting (Milestone 5, spec Module Eleven).
 *
 * Same fetch-all + reduce-in-JS convention as service.ts/segments.ts (no
 * relations() defined anywhere in this schema, and dataset sizes here are
 * small admin-tool scale). Read-only throughout — no writes, ever. Every
 * number here comes from actual database records; nothing is fabricated or
 * estimated beyond what's explicitly labeled as such.
 */
import { eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import type { LeadRow, LeadActivityRow } from "@/db/schema";
import { LEAD_CHANNELS } from "./validation";
import { bucketBudget, formatLostReason, hoursBetween, round1, BUDGET_BUCKETS, BUDGET_BUCKET_LABEL } from "./report-helpers";

const CHANNEL_LABEL: Record<string, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  website: "Website",
  phone_call: "Phone Call",
  other: "Other",
};

const PROPERTY_TYPE_LABEL: Record<string, string> = {
  villa: "Villa",
  apartment: "Apartment",
  hotel: "Hotel",
  hostel: "Hostel",
};

/** A booking in one of these states is a real stay — same list segments.ts
 *  uses for the exact same read-only phone-matching join. */
const REAL_BOOKING_STATUSES = ["CONFIRMED", "CHECKED_IN", "COMPLETED", "CHECKED_OUT"] as const;

export type DateRange = { from?: Date; to?: Date };

export type GroupCount = { key: string; label: string; count: number };

export type EnquiryReport = {
  totalLeads: number;
  totalBySource: GroupCount[];
  byWhatsAppNumber: GroupCount[];
  byStaff: GroupCount[];
  byLocation: GroupCount[];
  byPropertyType: GroupCount[];
  byBudget: GroupCount[];
  conversionRate: number;
  avgResponseTimeHours: number | null;
  avgResponseSampleSize: number;
  bookingConversionBySource: Array<{
    channel: string;
    label: string;
    leadCount: number;
    bookedCount: number;
    rate: number;
  }>;
  lostReasons: GroupCount[];
  campaignPerformance: Array<{
    id: string;
    name: string;
    channel: string;
    status: string;
    recipientCount: number;
    responses: number | null;
    bookings: number | null;
    revenuePaise: number | null;
    responseRate: number | null;
  }>;
};

function inRange(d: Date, range: DateRange): boolean {
  if (range.from && d < range.from) return false;
  if (range.to && d > range.to) return false;
  return true;
}

function groupCount<T>(
  rows: T[],
  keyOf: (row: T) => string,
  labelOf: (key: string) => string,
): GroupCount[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = keyOf(row);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, count]) => ({ key, label: labelOf(key), count }))
    .sort((a, b) => b.count - a.count);
}

export async function getEnquiryReport(range: DateRange): Promise<EnquiryReport> {
  const db = getDb();

  const [allLeads, allActivities, staffList, accounts, allCampaigns, recipientRows, bookingRows] =
    await Promise.all([
      db.query.leads.findMany(),
      db.query.leadActivities.findMany(),
      db.query.staff.findMany(),
      db.query.communicationAccounts.findMany(),
      db.query.campaigns.findMany(),
      db
        .select({ campaignId: schema.campaignRecipients.campaignId, count: sql<number>`count(*)` })
        .from(schema.campaignRecipients)
        .groupBy(schema.campaignRecipients.campaignId),
      db
        .select({ phoneNormalized: schema.users.phoneNormalized })
        .from(schema.bookings)
        .innerJoin(schema.users, eq(schema.bookings.guestId, schema.users.id))
        .where(inArray(schema.bookings.bookingStatus, [...REAL_BOOKING_STATUSES])),
    ]);

  const leads = allLeads.filter((l) => inRange(l.createdAt, range));

  const staffById = new Map(staffList.map((s) => [s.id, s.name]));
  const accountById = new Map(accounts.map((a) => [a.id, a.name]));

  const totalBySource = groupCount(leads, (l) => l.channel, (k) => CHANNEL_LABEL[k] ?? k);
  const byWhatsAppNumber = groupCount(
    leads,
    (l) => l.communicationAccountId ?? "not_set",
    (k) => (k === "not_set" ? "Not set" : (accountById.get(k) ?? "Unknown account")),
  );
  const byStaff = groupCount(
    leads,
    (l) => l.assignedStaffId ?? "unassigned",
    (k) => (k === "unassigned" ? "Unassigned" : (staffById.get(k) ?? "Unknown staff")),
  );
  const byLocation = groupCount(
    leads,
    (l) => l.preferredLocation?.trim() || "not_specified",
    (k) => (k === "not_specified" ? "Not specified" : k),
  );
  const byPropertyType = groupCount(
    leads,
    (l) => l.propertyType ?? "not_specified",
    (k) => (k === "not_specified" ? "Not specified" : (PROPERTY_TYPE_LABEL[k] ?? k)),
  );
  const byBudgetUnsorted = groupCount(leads, (l) => bucketBudget(l.budgetPerNightPaise), (k) => BUDGET_BUCKET_LABEL[k as keyof typeof BUDGET_BUCKET_LABEL] ?? k);
  // Budget buckets read better in their natural low→high order than by count.
  const byBudget = BUDGET_BUCKETS.map(
    (key) => byBudgetUnsorted.find((g) => g.key === key) ?? { key, label: BUDGET_BUCKET_LABEL[key], count: 0 },
  );

  const converted = leads.filter((l) => l.status === "BOOKED").length;
  const conversionRate = leads.length > 0 ? round1((converted / leads.length) * 100) : 0;

  const leadIds = new Set(leads.map((l) => l.id));
  const activitiesByLead = new Map<string, LeadActivityRow[]>();
  for (const a of allActivities) {
    if (!leadIds.has(a.leadId)) continue;
    const list = activitiesByLead.get(a.leadId) ?? [];
    list.push(a);
    activitiesByLead.set(a.leadId, list);
  }

  let totalResponseHours = 0;
  let avgResponseSampleSize = 0;
  for (const lead of leads) {
    const acts = (activitiesByLead.get(lead.id) ?? []).slice().sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
    const firstResponse = acts.find(
      (a) => a.type === "outgoing_message" || (a.type === "status_changed" && a.toStatus && a.toStatus !== "NEW"),
    );
    if (firstResponse) {
      totalResponseHours += hoursBetween(lead.createdAt, firstResponse.createdAt);
      avgResponseSampleSize += 1;
    }
  }
  const avgResponseTimeHours = avgResponseSampleSize > 0 ? round1(totalResponseHours / avgResponseSampleSize) : null;

  const lostActivities = allActivities.filter((a) => leadIds.has(a.leadId) && a.type === "status_changed" && a.toStatus === "LOST");
  const lostReasons = groupCount(lostActivities, (a) => formatLostReason(a.note), (k) => k);

  const bookedPhones = new Set(bookingRows.map((r) => r.phoneNormalized).filter((p): p is string => !!p));
  const bookingConversionBySource = LEAD_CHANNELS.map((channel) => {
    const group = leads.filter((l: LeadRow) => l.channel === channel);
    const bookedCount = group.filter((l) => l.phoneNormalized && bookedPhones.has(l.phoneNormalized)).length;
    return {
      channel,
      label: CHANNEL_LABEL[channel] ?? channel,
      leadCount: group.length,
      bookedCount,
      rate: group.length > 0 ? round1((bookedCount / group.length) * 100) : 0,
    };
  }).filter((g) => g.leadCount > 0);

  const recipientCountByCampaign = new Map(recipientRows.map((r) => [r.campaignId, Number(r.count)]));
  const campaignsInRange = allCampaigns.filter((c) => inRange(c.createdAt, range));
  const campaignPerformance = campaignsInRange
    .map((c) => {
      const recipientCount = recipientCountByCampaign.get(c.id) ?? 0;
      const responseRate =
        recipientCount > 0 && c.manualResponsesCount !== null
          ? round1((c.manualResponsesCount / recipientCount) * 100)
          : null;
      return {
        id: c.id,
        name: c.name,
        channel: CHANNEL_LABEL[c.channel] ?? c.channel,
        status: c.status,
        recipientCount,
        responses: c.manualResponsesCount,
        bookings: c.manualBookingsCount,
        revenuePaise: c.manualRevenuePaise,
        responseRate,
      };
    })
    .sort((a, b) => b.recipientCount - a.recipientCount);

  return {
    totalLeads: leads.length,
    totalBySource,
    byWhatsAppNumber,
    byStaff,
    byLocation: byLocation.slice(0, 15),
    byPropertyType,
    byBudget,
    conversionRate,
    avgResponseTimeHours,
    avgResponseSampleSize,
    bookingConversionBySource,
    lostReasons,
    campaignPerformance,
  };
}
