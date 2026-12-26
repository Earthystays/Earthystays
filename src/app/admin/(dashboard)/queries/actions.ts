"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-audit";
import {
  createLead,
  findLeadsByPhone,
  updateLeadStatus,
  assignLead,
} from "@/lib/queries/service";
import { createLeadSchema, LEAD_STATUSES } from "@/lib/queries/validation";
import type { LeadRow } from "@/db/schema";

type ActionResult = { ok: true } | { ok: false; error?: string };

export async function checkDuplicateLeadAction(phone: string): Promise<LeadRow[]> {
  await requireAdmin();
  if (!phone || phone.trim().length < 7) return [];
  return findLeadsByPhone(phone);
}

export async function createLeadAction(
  input: unknown,
): Promise<ActionResult & { leadNumber?: string }> {
  await requireAdmin();
  const parsed = createLeadSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const lead = await createLead(parsed.data);
  await logAdminAction({
    action: "lead.created",
    entity: "lead",
    entityId: lead.id,
    summary: `Lead ${lead.leadNumber} created for ${lead.guestName}`,
  });
  revalidatePath("/admin/queries");
  return { ok: true, leadNumber: lead.leadNumber };
}

export async function updateLeadStatusAction(
  id: string,
  status: string,
  note?: string,
): Promise<ActionResult> {
  await requireAdmin();
  if (!(LEAD_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, error: "Unknown status" };
  }
  try {
    await updateLeadStatus(id, status as (typeof LEAD_STATUSES)[number], note);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not update" };
  }
  await logAdminAction({
    action: "lead.status_changed",
    entity: "lead",
    entityId: id,
    summary: `Lead status set to ${status}`,
  });
  revalidatePath("/admin/queries");
  return { ok: true };
}

export async function assignLeadAction(
  id: string,
  staffId: string | null,
): Promise<ActionResult> {
  await requireAdmin();
  try {
    await assignLead(id, staffId);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not assign" };
  }
  await logAdminAction({
    action: "lead.assigned",
    entity: "lead",
    entityId: id,
    summary: staffId ? "Lead assigned" : "Lead unassigned",
  });
  revalidatePath("/admin/queries");
  return { ok: true };
}
