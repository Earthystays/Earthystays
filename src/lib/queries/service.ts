/**
 * Query & Marketing Management System — Milestone 1 service layer.
 *
 * Thin, direct Drizzle calls (no relations() are defined anywhere in this
 * schema, so joins are done in JS — same convention as
 * src/app/admin/(dashboard)/bookings/page.tsx). Dataset sizes here (leads,
 * staff, communication accounts) are small admin-tool scale, so fetch-all +
 * filter-in-JS is the deliberate choice, matching that existing page.
 */
import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, type Tx } from "@/db/client";
import * as schema from "@/db/schema";
import type { LeadRow, StaffRow } from "@/db/schema";
import { normalizePhone } from "@/lib/booking/guest-matching";
import { rupeesToPaise } from "@/db/schema";
import { formatLeadNumber } from "./lead-number";
import { QueryError } from "./errors";
import { upsertContactFromLead } from "./contacts";
import type { CreateLeadInput } from "./validation";

type LeadStatus = (typeof schema.leadStatus.enumValues)[number];

export async function createLead(input: CreateLeadInput): Promise<LeadRow> {
  const db = getDb();
  const phoneNormalized = normalizePhone(input.phone);
  const now = new Date();

  return db.transaction(async (tx) => {
    const [{ seq }] = (await tx.execute(
      sql`select nextval('lead_number_seq') as seq`,
    )) as unknown as Array<{ seq: number }>;
    const leadNumber = formatLeadNumber(Number(seq), now);

    const [lead] = await tx
      .insert(schema.leads)
      .values({
        leadNumber,
        guestName: input.guestName,
        phone: input.phone,
        phoneNormalized,
        email: input.email || undefined,
        channel: input.channel,
        communicationAccountId: input.communicationAccountId,
        checkIn: input.checkIn || undefined,
        checkOut: input.checkOut || undefined,
        adultsCount: input.adultsCount,
        childrenCount: input.childrenCount,
        budgetPerNightPaise:
          input.budgetPerNightRupees !== undefined
            ? rupeesToPaise(input.budgetPerNightRupees)
            : undefined,
        preferredLocation: input.preferredLocation,
        propertyType: input.propertyType,
        bedrooms: input.bedrooms,
        privatePoolRequired: input.privatePoolRequired ?? false,
        petFriendly: input.petFriendly ?? false,
        specialRequirements: input.specialRequirements,
        assignedStaffId: input.assignedStaffId,
        internalNotes: input.internalNotes,
        status: "NEW",
        lastActivityAt: now,
      })
      .returning();

    await tx.insert(schema.leadActivities).values({
      leadId: lead.id,
      type: "created",
      toStatus: "NEW",
    });

    return lead;
  }).then(async (lead) => {
    // Best-effort, outside the lead-creation transaction: a contacts-table
    // hiccup must never roll back (or fail) creating the lead itself.
    try {
      await upsertContactFromLead(lead);
    } catch (err) {
      console.error("[queries] failed to upsert marketing contact from lead", err);
    }
    return lead;
  });
}

/** Dedup lookup used by the Add Enquiry form before inserting. Phone match
 *  only — same rule as guest-matching.ts (email is never a dedupe key). */
export async function findLeadsByPhone(phone: string): Promise<LeadRow[]> {
  const normalized = normalizePhone(phone);
  if (!normalized) return [];
  const db = getDb();
  return db.query.leads.findMany({
    where: eq(schema.leads.phoneNormalized, normalized),
    orderBy: [desc(schema.leads.createdAt)],
  });
}

/** Reverse-lookup from a website Inquiry (the legacy `inquiries.json`/
 *  StoredInquiry system) back to the lead `createLeadFromWebsiteInquiry`
 *  (website-leads.ts) created from it — so the Inquiries admin can link
 *  straight into the richer Queries CRM instead of staff working the same
 *  guest twice. No FK: the only record of the link is the plain-text
 *  `... — ref <inquiryId>.` suffix that function already stamps onto
 *  `internalNotes` at creation time, so this is a read-only match against
 *  an existing convention, not a new column. Returns at most one entry per
 *  requested id — if a guest re-submitted and got deduped onto the same
 *  lead more than once, only its original creating ref matches here (later
 *  ones land as timeline notes instead, see website-leads.ts). */
export async function findLeadRefsForWebsiteInquiries(
  inquiryIds: string[],
): Promise<Map<string, Pick<LeadRow, "id" | "leadNumber" | "status">>> {
  const wanted = new Set(inquiryIds);
  const map = new Map<string, Pick<LeadRow, "id" | "leadNumber" | "status">>();
  if (wanted.size === 0) return map;

  const db = getDb();
  const rows = await db.query.leads.findMany({
    where: sql`${schema.leads.internalNotes} LIKE ${"%ref %"}`,
    columns: { id: true, leadNumber: true, status: true, internalNotes: true },
  });
  for (const row of rows) {
    const match = row.internalNotes?.match(/ref (\S+)\.$/);
    const inquiryId = match?.[1];
    if (inquiryId && wanted.has(inquiryId)) {
      map.set(inquiryId, { id: row.id, leadNumber: row.leadNumber, status: row.status });
    }
  }
  return map;
}

export async function listLeads(): Promise<LeadRow[]> {
  const db = getDb();
  return db.query.leads.findMany({ orderBy: [desc(schema.leads.lastActivityAt)] });
}

export async function getLead(id: string): Promise<LeadRow | undefined> {
  const db = getDb();
  return db.query.leads.findFirst({ where: eq(schema.leads.id, id) });
}

async function recordStatusChange(
  tx: Tx,
  lead: LeadRow,
  nextStatus: LeadStatus,
  note?: string,
): Promise<void> {
  const now = new Date();
  await tx
    .update(schema.leads)
    .set({ status: nextStatus, lastActivityAt: now, updatedAt: now })
    .where(eq(schema.leads.id, lead.id));
  await tx.insert(schema.leadActivities).values({
    leadId: lead.id,
    type: "status_changed",
    fromStatus: lead.status,
    toStatus: nextStatus,
    note,
  });
}

export async function updateLeadStatus(
  id: string,
  status: LeadStatus,
  note?: string,
): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    const lead = await tx.query.leads.findFirst({ where: eq(schema.leads.id, id) });
    if (!lead) throw new QueryError("LEAD_NOT_FOUND", `Lead ${id} not found`);
    await recordStatusChange(tx, lead, status, note);
  });
}

export async function updateLeadStatusBulk(ids: string[], status: LeadStatus): Promise<number> {
  if (ids.length === 0) return 0;
  const db = getDb();
  return db.transaction(async (tx) => {
    const rows = await tx.query.leads.findMany({ where: inArray(schema.leads.id, ids) });
    for (const lead of rows) {
      await recordStatusChange(tx, lead, status);
    }
    return rows.length;
  });
}

export async function assignLead(id: string, staffId: string | null): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    const lead = await tx.query.leads.findFirst({ where: eq(schema.leads.id, id) });
    if (!lead) throw new QueryError("LEAD_NOT_FOUND", `Lead ${id} not found`);
    const now = new Date();

    // Resolve both names before the row's prior assignedStaffId is
    // overwritten, so the timeline entry reads as a real reassignment
    // ("Priya Sharma → Arjun Mehta") instead of the bare, undetailed
    // "assigned" event it used to be — reuses the existing nullable `note`
    // column, no schema change.
    const ids = [lead.assignedStaffId, staffId].filter((v): v is string => v !== null);
    const staffRows = ids.length > 0 ? await tx.query.staff.findMany({ where: inArray(schema.staff.id, ids) }) : [];
    const nameById = new Map(staffRows.map((s) => [s.id, s.name]));
    const label = (sid: string | null) => (sid ? (nameById.get(sid) ?? "Unknown staff") : "Unassigned");
    const note = `${label(lead.assignedStaffId)} → ${label(staffId)}`;

    await tx
      .update(schema.leads)
      .set({ assignedStaffId: staffId, lastActivityAt: now, updatedAt: now })
      .where(eq(schema.leads.id, id));
    await tx.insert(schema.leadActivities).values({ leadId: id, type: "assigned", note });
  });
}

/** Reservation Productivity — lets staff correct a lead's own stated
 *  requirements after creation (guest count, budget, location, etc. can
 *  change mid-conversation). Re-matching properties just means re-loading
 *  the lead page afterward — findMatchingProperties() already recomputes
 *  from the lead row on every render. */
export async function updateLeadCriteria(
  id: string,
  input: {
    checkIn?: string;
    checkOut?: string;
    preferredLocation?: string;
    propertyType?: (typeof schema.propertyType.enumValues)[number];
    budgetPerNightRupees?: number;
    bedrooms?: number;
    privatePoolRequired?: boolean;
    petFriendly?: boolean;
    adultsCount?: number;
    childrenCount?: number;
  },
): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    const lead = await tx.query.leads.findFirst({ where: eq(schema.leads.id, id) });
    if (!lead) throw new QueryError("LEAD_NOT_FOUND", `Lead ${id} not found`);
    const now = new Date();
    await tx
      .update(schema.leads)
      .set({
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        preferredLocation: input.preferredLocation,
        propertyType: input.propertyType,
        budgetPerNightPaise:
          input.budgetPerNightRupees !== undefined ? rupeesToPaise(input.budgetPerNightRupees) : undefined,
        bedrooms: input.bedrooms,
        privatePoolRequired: input.privatePoolRequired,
        petFriendly: input.petFriendly,
        adultsCount: input.adultsCount,
        childrenCount: input.childrenCount,
        lastActivityAt: now,
        updatedAt: now,
      })
      .where(eq(schema.leads.id, id));
    await tx.insert(schema.leadActivities).values({ leadId: id, type: "note", note: "Requirements updated" });
  });
}

/* ───────────────────────── Staff + communication accounts ───────────────────────── */

export async function listStaff() {
  const db = getDb();
  return db.query.staff.findMany({ orderBy: [desc(schema.staff.createdAt)] });
}

export async function createStaff(input: { name: string; email?: string }) {
  const db = getDb();
  const [row] = await db
    .insert(schema.staff)
    .values({ name: input.name, email: input.email || undefined })
    .returning();
  return row;
}

export async function setStaffActive(id: string, isActive: boolean) {
  const db = getDb();
  await db.update(schema.staff).set({ isActive, updatedAt: new Date() }).where(eq(schema.staff.id, id));
}

/** The one staff member new website enquiries are auto-assigned to (Milestone
 *  5, Module Ten) — spec says "a default staff member" (singular), not
 *  round-robin. */
export async function getDefaultWebsiteLeadStaff(): Promise<StaffRow | undefined> {
  const db = getDb();
  return db.query.staff.findFirst({ where: eq(schema.staff.isDefaultForWebsiteLeads, true) });
}

/** Sets the single default; clears it from everyone else first so at most
 *  one row is ever true. Pass `null` to leave new website leads unassigned. */
export async function setDefaultWebsiteLeadStaff(staffId: string | null): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.update(schema.staff).set({ isDefaultForWebsiteLeads: false, updatedAt: new Date() });
    if (staffId) {
      await tx
        .update(schema.staff)
        .set({ isDefaultForWebsiteLeads: true, updatedAt: new Date() })
        .where(eq(schema.staff.id, staffId));
    }
  });
}

export async function listCommunicationAccounts() {
  const db = getDb();
  return db.query.communicationAccounts.findMany({
    orderBy: [desc(schema.communicationAccounts.createdAt)],
  });
}

export async function createCommunicationAccount(input: {
  name: string;
  kind: "whatsapp" | "instagram";
  displayIdentifier?: string;
  responsibleStaffId?: string;
  notes?: string;
  cloudApiPhoneNumberId?: string;
}) {
  const db = getDb();
  const [row] = await db
    .insert(schema.communicationAccounts)
    .values({
      name: input.name,
      kind: input.kind,
      displayIdentifier: input.displayIdentifier,
      responsibleStaffId: input.responsibleStaffId,
      notes: input.notes,
      cloudApiPhoneNumberId: input.cloudApiPhoneNumberId,
      cloudApiEnabled: !!input.cloudApiPhoneNumberId,
    })
    .returning();
  return row;
}

export async function setCommunicationAccountActive(id: string, isActive: boolean) {
  const db = getDb();
  await db
    .update(schema.communicationAccounts)
    .set({ isActive, updatedAt: new Date() })
    .where(eq(schema.communicationAccounts.id, id));
}

/* ───────────────────────── Milestone 2: timeline + follow-ups ───────────────────────── */

type LeadActivityType = (typeof schema.leadActivityType.enumValues)[number];
/** Conversation-entry types only — system events (created/status_changed/
 *  assigned) are written by their own functions above, never through here. */
export type ConversationEntryType = Exclude<
  LeadActivityType,
  "created" | "status_changed" | "assigned"
>;

export async function addLeadTimelineEntry(
  leadId: string,
  input: {
    type: ConversationEntryType;
    body?: string;
    channel?: (typeof schema.leadChannel.enumValues)[number];
    communicationAccountId?: string;
    staffId?: string;
    attachmentUrl?: string;
  },
): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    const lead = await tx.query.leads.findFirst({ where: eq(schema.leads.id, leadId) });
    if (!lead) throw new QueryError("LEAD_NOT_FOUND", `Lead ${leadId} not found`);
    const now = new Date();
    await tx.insert(schema.leadActivities).values({
      leadId,
      type: input.type,
      note: input.body,
      channel: input.channel,
      communicationAccountId: input.communicationAccountId,
      staffId: input.staffId,
      attachmentUrl: input.attachmentUrl,
    });
    await tx
      .update(schema.leads)
      .set({ lastActivityAt: now, updatedAt: now })
      .where(eq(schema.leads.id, leadId));
  });
}

export async function listLeadTimeline(leadId: string) {
  const db = getDb();
  return db.query.leadActivities.findMany({
    where: eq(schema.leadActivities.leadId, leadId),
    orderBy: [asc(schema.leadActivities.createdAt)],
  });
}

export async function createFollowUp(
  leadId: string,
  input: { dueAt: string; note?: string; assignedStaffId?: string },
) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const lead = await tx.query.leads.findFirst({ where: eq(schema.leads.id, leadId) });
    if (!lead) throw new QueryError("LEAD_NOT_FOUND", `Lead ${leadId} not found`);
    const [row] = await tx
      .insert(schema.leadFollowUps)
      .values({
        leadId,
        dueAt: input.dueAt,
        note: input.note,
        assignedStaffId: input.assignedStaffId ?? lead.assignedStaffId ?? undefined,
      })
      .returning();
    await tx.insert(schema.leadActivities).values({
      leadId,
      type: "follow_up_logged",
      note: `Follow-up scheduled for ${input.dueAt}${input.note ? ` — ${input.note}` : ""}`,
    });
    return row;
  });
}

export async function completeFollowUp(id: string): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    const followUp = await tx.query.leadFollowUps.findFirst({
      where: eq(schema.leadFollowUps.id, id),
    });
    if (!followUp) throw new QueryError("FOLLOW_UP_NOT_FOUND", `Follow-up ${id} not found`);
    const now = new Date();
    await tx
      .update(schema.leadFollowUps)
      .set({ isCompleted: true, completedAt: now, updatedAt: now })
      .where(eq(schema.leadFollowUps.id, id));
    await tx.insert(schema.leadActivities).values({
      leadId: followUp.leadId,
      type: "follow_up_logged",
      note: "Follow-up completed",
    });
  });
}

export async function rescheduleFollowUp(id: string, newDueAt: string): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    const followUp = await tx.query.leadFollowUps.findFirst({
      where: eq(schema.leadFollowUps.id, id),
    });
    if (!followUp) throw new QueryError("FOLLOW_UP_NOT_FOUND", `Follow-up ${id} not found`);
    await tx
      .update(schema.leadFollowUps)
      .set({ dueAt: newDueAt, updatedAt: new Date() })
      .where(eq(schema.leadFollowUps.id, id));
    await tx.insert(schema.leadActivities).values({
      leadId: followUp.leadId,
      type: "follow_up_logged",
      note: `Follow-up rescheduled to ${newDueAt}`,
    });
  });
}

export async function listFollowUps() {
  const db = getDb();
  return db.query.leadFollowUps.findMany({ orderBy: [asc(schema.leadFollowUps.dueAt)] });
}

export async function listFollowUpsForLead(leadId: string) {
  const db = getDb();
  return db.query.leadFollowUps.findMany({
    where: eq(schema.leadFollowUps.leadId, leadId),
    orderBy: [asc(schema.leadFollowUps.dueAt)],
  });
}
