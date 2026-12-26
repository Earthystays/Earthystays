"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-audit";
import {
  createCampaign,
  updateCampaign,
  finalizeCampaignRecipients,
  approveCampaign,
  markCampaignCompleted,
  recordCampaignResults,
} from "@/lib/queries/campaigns";
import {
  createCampaignSchema,
  updateCampaignSchema,
  recordCampaignResultsSchema,
} from "@/lib/queries/validation";

type ActionResult = { ok: true } | { ok: false; error?: string };

export async function createCampaignAction(
  input: unknown,
): Promise<ActionResult & { campaignId?: string }> {
  await requireAdmin();
  const parsed = createCampaignSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const row = await createCampaign({
    ...parsed.data,
    imageUrl: parsed.data.imageUrl || undefined,
    ctaUrl: parsed.data.ctaUrl || undefined,
    // An empty string is a valid "not filled in" value from the form, but
    // Postgres's date type rejects "" outright — only a real date or
    // nothing at all (same fix as leads.checkIn/checkOut in Milestone 1).
    scheduledDate: parsed.data.scheduledDate || undefined,
  });
  await logAdminAction({
    action: "campaign.created",
    entity: "campaign",
    entityId: row.id,
    summary: `Campaign "${row.name}" created (${row.channel})`,
  });
  revalidatePath("/admin/broadcasts");
  return { ok: true, campaignId: row.id };
}

export async function updateCampaignAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = updateCampaignSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { id, ...rest } = parsed.data;
  try {
    await updateCampaign(id, { ...rest, scheduledDate: rest.scheduledDate || undefined });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not update" };
  }
  await logAdminAction({ action: "campaign.edited", entity: "campaign", entityId: id, summary: "Campaign updated" });
  revalidatePath(`/admin/broadcasts/${id}`);
  return { ok: true };
}

export async function finalizeCampaignRecipientsAction(id: string): Promise<ActionResult & { count?: number }> {
  await requireAdmin();
  try {
    const count = await finalizeCampaignRecipients(id);
    await logAdminAction({
      action: "campaign.recipients_finalized",
      entity: "campaign",
      entityId: id,
      summary: `${count} eligible recipients finalized`,
    });
    revalidatePath(`/admin/broadcasts/${id}`);
    return { ok: true, count };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not finalize recipients" };
  }
}

export async function approveCampaignAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await approveCampaign(id);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not approve" };
  }
  await logAdminAction({ action: "campaign.approved", entity: "campaign", entityId: id, summary: "Campaign approved" });
  revalidatePath(`/admin/broadcasts/${id}`);
  revalidatePath("/admin/broadcasts");
  return { ok: true };
}

export async function markCampaignCompletedAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await markCampaignCompleted(id);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not mark completed" };
  }
  await logAdminAction({ action: "campaign.completed", entity: "campaign", entityId: id, summary: "Campaign marked completed" });
  revalidatePath(`/admin/broadcasts/${id}`);
  revalidatePath("/admin/broadcasts");
  return { ok: true };
}

export async function recordCampaignResultsAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = recordCampaignResultsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { id, ...rest } = parsed.data;
  await recordCampaignResults(id, rest);
  await logAdminAction({ action: "campaign.results_recorded", entity: "campaign", entityId: id, summary: "Results recorded" });
  revalidatePath(`/admin/broadcasts/${id}`);
  return { ok: true };
}
