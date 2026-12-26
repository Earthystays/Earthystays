/**
 * Broadcast Manager — campaign persistence (Milestone 4, spec Module Nine).
 *
 * Lifecycle: DRAFT → (finalizeCampaignRecipients) → PENDING_APPROVAL →
 * (approveCampaign) → APPROVED → (markCampaignCompleted) → COMPLETED.
 * Export (the API route) is only allowed at APPROVED or later — see
 * src/app/api/admin/broadcasts/[id]/export/route.ts.
 *
 * Nothing here ever sends anything. "Completing" a campaign is staff
 * recording that THEY sent it manually via the official WhatsApp Business
 * app or Instagram — never an automated send.
 */
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { QueryError } from "./errors";
import { resolveSegment, type SegmentKey, type CustomFilter } from "./segments";

export async function createCampaign(input: {
  name: string;
  objective?: string;
  channel: "whatsapp" | "instagram";
  sendingAccountId?: string;
  audienceSegmentKey: string;
  customFilterJson?: CustomFilter;
  message: string;
  imageUrl?: string;
  ctaText?: string;
  ctaUrl?: string;
  scheduledDate?: string;
  internalNotes?: string;
  createdByStaffId?: string;
}) {
  const db = getDb();
  const [row] = await db.insert(schema.campaigns).values(input).returning();
  return row;
}

export async function updateCampaign(
  id: string,
  input: Partial<{
    name: string;
    objective: string;
    sendingAccountId: string;
    audienceSegmentKey: string;
    customFilterJson: CustomFilter;
    message: string;
    imageUrl: string;
    ctaText: string;
    ctaUrl: string;
    scheduledDate: string;
    internalNotes: string;
  }>,
): Promise<void> {
  const db = getDb();
  const existing = await db.query.campaigns.findFirst({ where: eq(schema.campaigns.id, id) });
  if (!existing) throw new QueryError("CAMPAIGN_NOT_FOUND", `Campaign ${id} not found`);
  await db
    .update(schema.campaigns)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(schema.campaigns.id, id));
}

export async function listCampaigns() {
  const db = getDb();
  return db.query.campaigns.findMany({ orderBy: [desc(schema.campaigns.createdAt)] });
}

export async function getCampaign(id: string) {
  const db = getDb();
  return db.query.campaigns.findFirst({ where: eq(schema.campaigns.id, id) });
}

export async function listCampaignRecipients(campaignId: string) {
  const db = getDb();
  return db.query.campaignRecipients.findMany({
    where: eq(schema.campaignRecipients.campaignId, campaignId),
  });
}

/** Resolves the campaign's segment NOW and freezes it into campaign_recipients
 *  — never recomputed afterward, so the export/report stay stable even if
 *  contacts change later. Replaces any previous snapshot for this campaign
 *  (re-finalizing while still in DRAFT/PENDING_APPROVAL is allowed). */
export async function finalizeCampaignRecipients(id: string): Promise<number> {
  const db = getDb();
  const campaign = await db.query.campaigns.findFirst({ where: eq(schema.campaigns.id, id) });
  if (!campaign) throw new QueryError("CAMPAIGN_NOT_FOUND", `Campaign ${id} not found`);

  const contacts = await resolveSegment(
    campaign.audienceSegmentKey as SegmentKey | "custom",
    (campaign.customFilterJson as CustomFilter | null) ?? undefined,
  );

  await db.transaction(async (tx) => {
    await tx.delete(schema.campaignRecipients).where(eq(schema.campaignRecipients.campaignId, id));
    if (contacts.length > 0) {
      await tx.insert(schema.campaignRecipients).values(
        contacts.map((c) => ({
          campaignId: id,
          contactId: c.id,
          phoneNormalized: c.phoneNormalized,
          name: c.name,
        })),
      );
    }
    await tx
      .update(schema.campaigns)
      .set({ status: "PENDING_APPROVAL", updatedAt: new Date() })
      .where(eq(schema.campaigns.id, id));
  });

  return contacts.length;
}

export async function approveCampaign(id: string, approvedByStaffId?: string): Promise<void> {
  const db = getDb();
  const campaign = await db.query.campaigns.findFirst({ where: eq(schema.campaigns.id, id) });
  if (!campaign) throw new QueryError("CAMPAIGN_NOT_FOUND", `Campaign ${id} not found`);
  if (campaign.status !== "PENDING_APPROVAL") {
    throw new QueryError("INVALID_INPUT", "Finalize the recipient list before approving");
  }
  await db
    .update(schema.campaigns)
    .set({ status: "APPROVED", approvedByStaffId, approvedAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.campaigns.id, id));
}

export async function markCampaignCompleted(id: string): Promise<void> {
  const db = getDb();
  const campaign = await db.query.campaigns.findFirst({ where: eq(schema.campaigns.id, id) });
  if (!campaign) throw new QueryError("CAMPAIGN_NOT_FOUND", `Campaign ${id} not found`);
  if (campaign.status !== "APPROVED") {
    throw new QueryError("INVALID_INPUT", "Only an approved campaign can be marked completed");
  }
  await db
    .update(schema.campaigns)
    .set({ status: "COMPLETED", completedAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.campaigns.id, id));
}

/** Manually recorded after the fact — never auto-computed (spec: no
 *  fabricated delivery/open/click metrics). */
export async function recordCampaignResults(
  id: string,
  input: { responses?: number; bookings?: number; revenueRupees?: number },
): Promise<void> {
  const db = getDb();
  await db
    .update(schema.campaigns)
    .set({
      manualResponsesCount: input.responses,
      manualBookingsCount: input.bookings,
      manualRevenuePaise: input.revenueRupees != null ? Math.round(input.revenueRupees * 100) : undefined,
      updatedAt: new Date(),
    })
    .where(eq(schema.campaigns.id, id));
}
