"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-audit";
import {
  addLeadTimelineEntry,
  createFollowUp,
  completeFollowUp,
  rescheduleFollowUp,
  getLead,
  updateLeadCriteria,
} from "@/lib/queries/service";
import {
  addTimelineEntrySchema,
  createFollowUpSchema,
  rescheduleFollowUpSchema,
  previewShareMessageSchema,
  shareSelectedPropertiesSchema,
  shareAvailabilitySelectionSchema,
  createAiDraftSchema,
  updateAiDraftStatusSchema,
  updateLeadCriteriaSchema,
} from "@/lib/queries/validation";
import { findMatchingProperties, buildPropertySharingMessage } from "@/lib/queries/property-matching";
import { createAiDraft, updateAiDraftStatus, getAiDraft } from "@/lib/queries/ai-drafts";
import { QueryError } from "@/lib/queries/errors";

type ActionResult = { ok: true } | { ok: false; error?: string };

export async function addTimelineEntryAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = addTimelineEntrySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { leadId, ...rest } = parsed.data;
  try {
    await addLeadTimelineEntry(leadId, {
      ...rest,
      attachmentUrl: rest.attachmentUrl || undefined,
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not save entry" };
  }
  await logAdminAction({
    action: "lead.timeline_entry_added",
    entity: "lead",
    entityId: leadId,
    summary: `Logged a ${rest.type.replace(/_/g, " ")} entry`,
  });
  revalidatePath(`/admin/queries/${leadId}`);
  return { ok: true };
}

export async function createFollowUpAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = createFollowUpSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { leadId, ...rest } = parsed.data;
  try {
    await createFollowUp(leadId, rest);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not schedule follow-up" };
  }
  await logAdminAction({
    action: "lead.follow_up_created",
    entity: "lead",
    entityId: leadId,
    summary: `Follow-up scheduled for ${rest.dueAt}`,
  });
  revalidatePath(`/admin/queries/${leadId}`);
  revalidatePath("/admin/queries/follow-ups");
  return { ok: true };
}

export async function completeFollowUpAction(id: string, leadId: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await completeFollowUp(id);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not complete follow-up" };
  }
  await logAdminAction({
    action: "lead.follow_up_completed",
    entity: "lead_follow_up",
    entityId: id,
    summary: "Follow-up marked complete",
  });
  revalidatePath(`/admin/queries/${leadId}`);
  revalidatePath("/admin/queries/follow-ups");
  return { ok: true };
}

export async function rescheduleFollowUpAction(
  input: unknown,
  leadId: string,
): Promise<ActionResult> {
  await requireAdmin();
  const parsed = rescheduleFollowUpSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  try {
    await rescheduleFollowUp(parsed.data.id, parsed.data.dueAt);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not reschedule" };
  }
  await logAdminAction({
    action: "lead.follow_up_rescheduled",
    entity: "lead_follow_up",
    entityId: parsed.data.id,
    summary: `Follow-up rescheduled to ${parsed.data.dueAt}`,
  });
  revalidatePath(`/admin/queries/${leadId}`);
  revalidatePath("/admin/queries/follow-ups");
  return { ok: true };
}

export async function updateLeadCriteriaAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = updateLeadCriteriaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { id, ...rest } = parsed.data;
  try {
    await updateLeadCriteria(id, rest);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not update requirements" };
  }
  await logAdminAction({
    action: "lead.criteria_updated",
    entity: "lead",
    entityId: id,
    summary: "Requirements updated",
  });
  revalidatePath(`/admin/queries/${id}`);
  return { ok: true };
}

/* ───────────────────────── Milestone 3 ───────────────────────── */

/** Builds the exact message `shareSelectedPropertiesAction` would send,
 *  WITHOUT writing anything — lets staff review/edit it first. Read-only,
 *  so it doesn't need an audit-log entry. */
export async function previewShareMessageAction(
  input: unknown,
): Promise<ActionResult & { message?: string }> {
  await requireAdmin();
  const parsed = previewShareMessageSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { leadId, slugs, customNote, priceOverrides } = parsed.data;

  const lead = await getLead(leadId);
  if (!lead) return { ok: false, error: "Lead not found" };

  const matches = await findMatchingProperties(lead);
  const selected = matches.filter((m) => slugs.includes(m.slug));
  if (selected.length === 0) return { ok: false, error: "Those properties are no longer available to share" };

  return { ok: true, message: buildPropertySharingMessage(lead, selected, { customNote, priceOverrides }) };
}

export async function shareSelectedPropertiesAction(
  input: unknown,
): Promise<ActionResult & { message?: string }> {
  await requireAdmin();
  const parsed = shareSelectedPropertiesSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { leadId, slugs, customNote, priceOverrides, message: editedMessage, channel } = parsed.data;

  const lead = await getLead(leadId);
  if (!lead) return { ok: false, error: "Lead not found" };

  // Recompute matches server-side rather than trusting client-supplied
  // property data — keeps the shared message's pricing/availability as
  // fresh as possible at the moment of sharing, and confirms the selection
  // is still valid even when an already-previewed `message` is supplied.
  const matches = await findMatchingProperties(lead);
  const selected = matches.filter((m) => slugs.includes(m.slug));
  if (selected.length === 0) return { ok: false, error: "Those properties are no longer available to share" };

  // An edited preview is logged verbatim — never silently regenerated out
  // from under a staff edit.
  const message = editedMessage ?? buildPropertySharingMessage(lead, selected, { customNote, priceOverrides });
  // `channel` is set only when staff used "Open in WhatsApp" — distinguishes
  // that from "Copy & log instead" (left unset) without a new column or a
  // new activity type; the row itself still only ever says "shared," never
  // "sent" or "delivered".
  await addLeadTimelineEntry(leadId, { type: "property_shared", body: message, channel });

  await logAdminAction({
    action: "lead.properties_shared",
    entity: "lead",
    entityId: leadId,
    summary: `Shared ${selected.length} ${selected.length === 1 ? "property" : "properties"}`,
  });
  revalidatePath(`/admin/queries/${leadId}`);
  // Returned so the client can best-effort copy it to the clipboard — the
  // log above has already succeeded regardless of whether that copy works.
  return { ok: true, message };
}

/** Logs a share built from the Desk-wide Availability search in Matching
 *  Properties — unlike shareSelectedPropertiesAction, there's no site-villa
 *  slug to re-validate server-side (these results don't all have a site
 *  page), so this trusts the already-composed, staff-reviewed message and
 *  just logs it — same audit trail (timeline entry + admin action log), no
 *  different from the staff's point of view. */
export async function shareAvailabilitySelectionAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = shareAvailabilitySelectionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { leadId, message, propertyCount, channel } = parsed.data;

  const lead = await getLead(leadId);
  if (!lead) return { ok: false, error: "Lead not found" };

  await addLeadTimelineEntry(leadId, { type: "property_shared", body: message, channel });

  await logAdminAction({
    action: "lead.properties_shared",
    entity: "lead",
    entityId: leadId,
    summary: `Shared ${propertyCount} ${propertyCount === 1 ? "property" : "properties"}`,
  });
  revalidatePath(`/admin/queries/${leadId}`);
  return { ok: true };
}

export async function createAiDraftAction(
  input: unknown,
): Promise<ActionResult & { draftId?: string }> {
  await requireAdmin();
  const parsed = createAiDraftSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const draft = await createAiDraft(parsed.data);
  await logAdminAction({
    action: "ai_draft.created",
    entity: "lead",
    entityId: parsed.data.leadId,
    summary: `AI draft saved (${parsed.data.template.replace(/_/g, " ")})`,
  });
  revalidatePath(`/admin/queries/${parsed.data.leadId}`);
  return { ok: true, draftId: draft.id };
}

export async function updateAiDraftStatusAction(
  input: unknown,
  leadId: string,
): Promise<ActionResult> {
  await requireAdmin();
  const parsed = updateAiDraftStatusSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  try {
    await updateAiDraftStatus(parsed.data.id, parsed.data.status, parsed.data.editedText);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not update draft" };
  }
  await logAdminAction({
    action: "ai_draft.status_changed",
    entity: "ai_draft",
    entityId: parsed.data.id,
    summary: `Draft set to ${parsed.data.status}`,
  });
  revalidatePath(`/admin/queries/${leadId}`);
  return { ok: true };
}

/** Marks a copied draft as sent AND logs it to the conversation timeline —
 *  the timeline stays the single source of truth for what was said, exactly
 *  like every other outgoing message (Milestone 2). Spec pipeline: DRAFT →
 *  APPROVED → COPIED → SENT_MANUALLY. */
export async function markAiDraftSentAction(id: string, leadId: string): Promise<ActionResult> {
  await requireAdmin();
  const draft = await getAiDraft(id);
  if (!draft) return { ok: false, error: "Draft not found" };
  if (draft.status !== "COPIED") {
    return { ok: false, error: "Copy the approved reply before marking it sent" };
  }
  const finalText = draft.editedText ?? draft.draftText ?? "";
  try {
    await addLeadTimelineEntry(leadId, { type: "outgoing_message", body: finalText });
    await updateAiDraftStatus(id, "SENT_MANUALLY");
  } catch (err) {
    if (err instanceof QueryError) return { ok: false, error: err.message };
    return { ok: false, error: "Could not mark as sent" };
  }
  await logAdminAction({
    action: "ai_draft.status_changed",
    entity: "ai_draft",
    entityId: id,
    summary: "Draft marked sent",
  });
  revalidatePath(`/admin/queries/${leadId}`);
  return { ok: true };
}
