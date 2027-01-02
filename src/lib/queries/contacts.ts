/**
 * Marketing Contacts — Milestone 4, spec Module Eight.
 *
 * isOptedIn/consentSource/consentAt/optOutAt are NEVER set directly anywhere
 * except setContactConsent() below, which also appends a
 * marketing_consent_events row — that pairing is the only way consent state
 * changes, so the audit trail can never drift from the current state.
 */
import { desc, eq } from "drizzle-orm";
import { getDb, type Tx } from "@/db/client";
import * as schema from "@/db/schema";
import type { LeadRow } from "@/db/schema";
import { QueryError } from "./errors";

/**
 * Best-effort: called from createLead() (Milestone 1). A failure here must
 * never block lead creation, so callers wrap this in try/catch — same
 * defensive convention as the nav badge counts in layout.tsx.
 *
 * Deliberately does NOT touch consent fields — an enquiry is not consent
 * (spec's own rule). Only backfills name/email/source if the contact is new
 * or those fields were previously empty; never overwrites a consent-bearing
 * contact's existing name with a later lead's (possibly worse) data.
 */
export async function upsertContactFromLead(lead: LeadRow): Promise<void> {
  if (!lead.phoneNormalized) return;
  const db = getDb();
  const existing = await db.query.marketingContacts.findFirst({
    where: eq(schema.marketingContacts.phoneNormalized, lead.phoneNormalized),
  });
  if (existing) {
    await db
      .update(schema.marketingContacts)
      .set({
        name: existing.name ?? lead.guestName,
        email: existing.email ?? lead.email ?? undefined,
        updatedAt: new Date(),
      })
      .where(eq(schema.marketingContacts.id, existing.id));
    return;
  }
  await db.insert(schema.marketingContacts).values({
    phoneNormalized: lead.phoneNormalized,
    name: lead.guestName,
    email: lead.email,
    firstSeenSource: lead.channel,
  });
}

export async function listContacts() {
  const db = getDb();
  return db.query.marketingContacts.findMany({ orderBy: [desc(schema.marketingContacts.createdAt)] });
}

export async function getContact(id: string) {
  const db = getDb();
  return db.query.marketingContacts.findFirst({ where: eq(schema.marketingContacts.id, id) });
}

export async function findContactByPhone(phoneNormalized: string) {
  const db = getDb();
  return db.query.marketingContacts.findFirst({
    where: eq(schema.marketingContacts.phoneNormalized, phoneNormalized),
  });
}

export async function createContact(input: {
  name: string;
  phone: string;
  email?: string;
  firstSeenSource?: (typeof schema.leadChannel.enumValues)[number];
}) {
  const { normalizePhone } = await import("@/lib/booking/guest-matching");
  const phoneNormalized = normalizePhone(input.phone);
  if (!phoneNormalized) throw new QueryError("INVALID_INPUT", "Could not parse that phone number");

  const db = getDb();
  const existing = await db.query.marketingContacts.findFirst({
    where: eq(schema.marketingContacts.phoneNormalized, phoneNormalized),
  });
  if (existing) throw new QueryError("INVALID_INPUT", "A contact with this phone number already exists");

  const [row] = await db
    .insert(schema.marketingContacts)
    .values({
      phoneNormalized,
      name: input.name,
      email: input.email,
      firstSeenSource: input.firstSeenSource,
    })
    .returning();
  return row;
}

async function recordConsentEvent(
  tx: Tx,
  contactId: string,
  type: (typeof schema.consentEventType.enumValues)[number],
  source?: string,
  note?: string,
): Promise<void> {
  await tx.insert(schema.marketingConsentEvents).values({ contactId, type, source, note });
}

/** The only way isOptedIn ever changes. Always writes a consent event. */
export async function setContactConsent(
  id: string,
  input: { isOptedIn: boolean; source?: string; note?: string },
): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    const contact = await tx.query.marketingContacts.findFirst({ where: eq(schema.marketingContacts.id, id) });
    if (!contact) throw new QueryError("CONTACT_NOT_FOUND", `Contact ${id} not found`);
    const now = new Date();
    await tx
      .update(schema.marketingContacts)
      .set({
        isOptedIn: input.isOptedIn,
        consentSource: input.isOptedIn ? (input.source ?? contact.consentSource) : contact.consentSource,
        consentAt: input.isOptedIn ? now : contact.consentAt,
        optOutAt: input.isOptedIn ? contact.optOutAt : now,
        updatedAt: now,
      })
      .where(eq(schema.marketingContacts.id, id));
    await recordConsentEvent(tx, id, input.isOptedIn ? "opted_in" : "opted_out", input.source, input.note);
  });
}

export async function setContactStatus(
  id: string,
  status: (typeof schema.contactStatus.enumValues)[number],
): Promise<void> {
  const db = getDb();
  await db
    .update(schema.marketingContacts)
    .set({ status, updatedAt: new Date() })
    .where(eq(schema.marketingContacts.id, id));
}

export async function listConsentEvents(contactId: string) {
  const db = getDb();
  return db.query.marketingConsentEvents.findMany({
    where: eq(schema.marketingConsentEvents.contactId, contactId),
    orderBy: [desc(schema.marketingConsentEvents.createdAt)],
  });
}

/** Leads sharing this contact's phone number — "guest history" per spec. */
export async function listLeadsForContact(phoneNormalized: string): Promise<LeadRow[]> {
  const db = getDb();
  return db.query.leads.findMany({
    where: eq(schema.leads.phoneNormalized, phoneNormalized),
    orderBy: [desc(schema.leads.createdAt)],
  });
}
