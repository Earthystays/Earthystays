"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-audit";
import {
  createStaff,
  setStaffActive,
  setDefaultWebsiteLeadStaff,
  createCommunicationAccount,
  setCommunicationAccountActive,
} from "@/lib/queries/service";
import { createStaffSchema, createCommunicationAccountSchema } from "@/lib/queries/validation";

type ActionResult = { ok: true } | { ok: false; error?: string };

export async function createStaffAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = createStaffSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const row = await createStaff({ name: parsed.data.name, email: parsed.data.email || undefined });
  await logAdminAction({ action: "staff.created", entity: "staff", entityId: row.id, summary: `Staff member ${row.name} added` });
  revalidatePath("/admin/settings/query-management");
  return { ok: true };
}

export async function setStaffActiveAction(id: string, isActive: boolean): Promise<ActionResult> {
  await requireAdmin();
  await setStaffActive(id, isActive);
  await logAdminAction({
    action: "staff.status_changed",
    entity: "staff",
    entityId: id,
    summary: isActive ? "Staff member reactivated" : "Staff member deactivated",
  });
  revalidatePath("/admin/settings/query-management");
  return { ok: true };
}

export async function setDefaultWebsiteLeadStaffAction(staffId: string | null): Promise<ActionResult> {
  await requireAdmin();
  await setDefaultWebsiteLeadStaff(staffId);
  await logAdminAction({
    action: "staff.default_website_assignee_changed",
    entity: "staff",
    entityId: staffId ?? undefined,
    summary: staffId ? "Default website-enquiry assignee set" : "Default website-enquiry assignee cleared",
  });
  revalidatePath("/admin/settings/query-management");
  return { ok: true };
}

export async function createCommunicationAccountAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = createCommunicationAccountSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const row = await createCommunicationAccount({
    name: parsed.data.name,
    kind: parsed.data.kind,
    displayIdentifier: parsed.data.displayIdentifier || undefined,
    responsibleStaffId: parsed.data.responsibleStaffId || undefined,
    notes: parsed.data.notes || undefined,
    cloudApiPhoneNumberId: parsed.data.cloudApiPhoneNumberId || undefined,
  });
  await logAdminAction({
    action: "communication_account.created",
    entity: "communication_account",
    entityId: row.id,
    summary: `Account ${row.name} added`,
  });
  revalidatePath("/admin/settings/query-management");
  return { ok: true };
}

export async function setCommunicationAccountActiveAction(id: string, isActive: boolean): Promise<ActionResult> {
  await requireAdmin();
  await setCommunicationAccountActive(id, isActive);
  await logAdminAction({
    action: "communication_account.status_changed",
    entity: "communication_account",
    entityId: id,
    summary: isActive ? "Account reactivated" : "Account deactivated",
  });
  revalidatePath("/admin/settings/query-management");
  return { ok: true };
}
