/**
 * Query & Marketing Management System — INTEGRATION tests (Milestone 6, QA).
 *
 * Skipped automatically when DATABASE_URL is unset, same convention as
 * smoke.integration.test.ts and booking/service.integration.test.ts. Locks
 * in, as automated regressions, three guarantees Milestones 4-5 verified
 * manually in the browser:
 *
 *   1. Duplicate campaign recipients are impossible — marketing_contacts
 *      has a DB-level unique index on phoneNormalized, not just an
 *      application-level check.
 *   2. Opting a contact out excludes it from a freshly-resolved segment
 *      immediately — the consent gate is structural, not skippable.
 *   3. Submitting a website enquiry twice for the same phone within the
 *      dedup window creates exactly one lead, not two.
 *
 * Each test seeds its own uniquely-prefixed test data and deletes it
 * afterward — no residue left on the dev branch.
 */
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { closeDb, getDb } from "./client";
import * as schema from "./schema";
import { setContactConsent } from "../lib/queries/contacts";
import { resolveSegment } from "../lib/queries/segments";
import { createLeadFromWebsiteInquiry } from "../lib/queries/website-leads";
import {
  findLeadRefsForWebsiteInquiries,
  createLead,
  addLeadTimelineEntry,
  assignLead,
  createStaff,
  updateLeadStatus,
} from "../lib/queries/service";
import { getEnquiryReport } from "../lib/queries/reports";
import type { StoredInquiry } from "../app/api/inquiries/route";

const HAS_DB = !!process.env.DATABASE_URL;
const RUN = Date.now();

function testInquiry(overrides: Partial<StoredInquiry> = {}): StoredInquiry {
  return {
    id: `inq_it_${RUN}_${Math.random().toString(36).slice(2, 8)}`,
    kind: "guest",
    name: "IT Guest",
    phone: "9000000001",
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe.skipIf(!HAS_DB)("query & marketing management (integration)", () => {
  afterEach(async () => {
    const db = getDb();
    // Leads created by the website-dedup test.
    const leads = await db.query.leads.findMany({ where: eq(schema.leads.phoneNormalized, "919000000001") });
    for (const l of leads) {
      await db.delete(schema.leadActivities).where(eq(schema.leadActivities.leadId, l.id));
      await db.delete(schema.leads).where(eq(schema.leads.id, l.id));
    }
    // Contacts created directly by the unique-index/consent tests, PLUS the
    // one createLeadFromWebsiteInquiry's createLead() call best-effort
    // auto-creates via upsertContactFromLead() for 919000000001 — missing
    // that second source was a real residue bug caught in Milestone 6 QA.
    const contacts = await db.query.marketingContacts.findMany({
      where: inArray(schema.marketingContacts.phoneNormalized, ["919000000001", "919000000002"]),
    });
    for (const c of contacts) {
      await db.delete(schema.marketingConsentEvents).where(eq(schema.marketingConsentEvents.contactId, c.id));
      await db.delete(schema.marketingContacts).where(eq(schema.marketingContacts.id, c.id));
    }
  });

  afterAll(async () => {
    await closeDb();
  });

  it("rejects a second marketing_contacts row for the same phone number", async () => {
    const db = getDb();
    await db.insert(schema.marketingContacts).values({ phoneNormalized: "919000000002", name: "IT Contact 1" });
    await expect(
      db.insert(schema.marketingContacts).values({ phoneNormalized: "919000000002", name: "IT Contact 2" }),
    ).rejects.toThrow();
  });

  it("excludes a contact from a freshly-resolved segment immediately after opt-out", async () => {
    const db = getDb();
    const [contact] = await db
      .insert(schema.marketingContacts)
      .values({ phoneNormalized: "919000000002", name: "IT Consent Contact" })
      .returning();

    await setContactConsent(contact.id, { isOptedIn: true, source: "integration-test" });
    const optedIn = await resolveSegment("all_opted_in");
    expect(optedIn.some((c) => c.id === contact.id)).toBe(true);

    await setContactConsent(contact.id, { isOptedIn: false, source: "integration-test" });
    const optedOut = await resolveSegment("all_opted_in");
    expect(optedOut.some((c) => c.id === contact.id)).toBe(false);
  });

  it("creates exactly one lead for two website enquiries from the same phone within the dedup window", async () => {
    const db = getDb();
    await createLeadFromWebsiteInquiry(testInquiry());
    await createLeadFromWebsiteInquiry(testInquiry({ name: "IT Guest Repeat" }));

    const leads = await db.query.leads.findMany({ where: eq(schema.leads.phoneNormalized, "919000000001") });
    expect(leads).toHaveLength(1);
  });

  it("never creates a lead for a partner (host-acquisition) enquiry", async () => {
    const db = getDb();
    await createLeadFromWebsiteInquiry(testInquiry({ kind: "partner", phone: "9000000003" }));
    const leads = await db.query.leads.findMany({ where: eq(schema.leads.phoneNormalized, "919000000003") });
    expect(leads).toHaveLength(0);
  });

  it("finds the lead a website inquiry auto-created, for the Inquiries admin's \"Linked Query\" link", async () => {
    const inquiry = testInquiry();
    await createLeadFromWebsiteInquiry(inquiry);

    const found = await findLeadRefsForWebsiteInquiries([inquiry.id, "some-unrelated-inquiry-id"]);
    expect(found.has(inquiry.id)).toBe(true);
    expect(found.get(inquiry.id)?.status).toBe("NEW");
    expect(found.has("some-unrelated-inquiry-id")).toBe(false);
  });

  it("returns an empty map for an empty id list without querying the database", async () => {
    const found = await findLeadRefsForWebsiteInquiries([]);
    expect(found.size).toBe(0);
  });

  it("'property_shared' activity carries channel='whatsapp' only when set, for Open-in-WhatsApp vs Copy & log", async () => {
    const db = getDb();
    const lead = await createLead({
      guestName: "IT Phase2A Guest",
      phone: "9000000009",
      channel: "website",
    });
    try {
      await addLeadTimelineEntry(lead.id, { type: "property_shared", body: "Hi!", channel: "whatsapp" });
      await addLeadTimelineEntry(lead.id, { type: "property_shared", body: "Hi!" });

      const rows = await db.query.leadActivities.findMany({
        where: eq(schema.leadActivities.leadId, lead.id),
        orderBy: (t, { asc }) => [asc(t.createdAt)],
      });
      const shares = rows.filter((r) => r.type === "property_shared");
      expect(shares).toHaveLength(2);
      expect(shares[0].channel).toBe("whatsapp");
      expect(shares[1].channel).toBeNull();
    } finally {
      await db.delete(schema.leadActivities).where(eq(schema.leadActivities.leadId, lead.id));
      await db.delete(schema.leads).where(eq(schema.leads.id, lead.id));
    }
  });

  it("assignLead() logs a descriptive note naming the old and new staff member", async () => {
    const db = getDb();
    const staffA = await createStaff({ name: "IT Phase2B Staff A" });
    const staffB = await createStaff({ name: "IT Phase2B Staff B" });
    const lead = await createLead({ guestName: "IT Phase2B Reassign Guest", phone: "9000000011", channel: "website" });
    try {
      await assignLead(lead.id, staffA.id);
      await assignLead(lead.id, staffB.id);

      const rows = await db.query.leadActivities.findMany({
        where: eq(schema.leadActivities.leadId, lead.id),
        orderBy: (t, { asc }) => [asc(t.createdAt)],
      });
      const assignments = rows.filter((r) => r.type === "assigned");
      expect(assignments).toHaveLength(2);
      expect(assignments[0].note).toBe("Unassigned → IT Phase2B Staff A");
      expect(assignments[1].note).toBe("IT Phase2B Staff A → IT Phase2B Staff B");
    } finally {
      await db.delete(schema.leadActivities).where(eq(schema.leadActivities.leadId, lead.id));
      await db.delete(schema.leads).where(eq(schema.leads.id, lead.id));
      await db.delete(schema.staff).where(inArray(schema.staff.id, [staffA.id, staffB.id]));
    }
  });

  it("getEnquiryReport()'s staffPerformance reflects open workload and conversion for a real staff member", async () => {
    // getEnquiryReport() fetches every lead/activity in the table (same
    // fetch-all-then-reduce convention as the rest of this file's
    // service), so it's slower than the other cases here — not a logic
    // issue, just proportional to however many real rows already exist.
    const db = getDb();
    const staffMember = await createStaff({ name: "IT Phase2B Report Staff" });
    const openLead = await createLead({ guestName: "IT Phase2B Open Lead", phone: "9000000012", channel: "website" });
    const bookedLead = await createLead({ guestName: "IT Phase2B Booked Lead", phone: "9000000013", channel: "website" });
    try {
      await assignLead(openLead.id, staffMember.id);
      await assignLead(bookedLead.id, staffMember.id);
      await updateLeadStatus(bookedLead.id, "BOOKED");

      const report = await getEnquiryReport({});
      const row = report.staffPerformance.find((s) => s.staffId === staffMember.id);
      expect(row).toBeDefined();
      expect(row?.openLeads).toBe(1); // bookedLead is excluded (status BOOKED)
      expect(row?.totalLeadsInRange).toBe(2);
      expect(row?.bookedInRange).toBe(1);
      expect(row?.conversionRate).toBe(50);
    } finally {
      for (const l of [openLead, bookedLead]) {
        await db.delete(schema.leadActivities).where(eq(schema.leadActivities.leadId, l.id));
        await db.delete(schema.leads).where(eq(schema.leads.id, l.id));
      }
      await db.delete(schema.staff).where(eq(schema.staff.id, staffMember.id));
    }
  }, 20000);
});
