"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-audit";
import { createContact, setContactConsent, setContactStatus } from "@/lib/queries/contacts";
import { createContactSchema, setContactConsentSchema, setContactStatusSchema } from "@/lib/queries/validation";

type ActionResult = { ok: true } | { ok: false; error?: string };

export async function createContactAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = createContactSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  try {
    const row = await createContact({ ...parsed.data, email: parsed.data.email || undefined });
    await logAdminAction({
      action: "contact.created",
      entity: "marketing_contact",
      entityId: row.id,
      summary: `Contact ${row.name} added`,
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not add contact" };
  }
  revalidatePath("/admin/contacts");
  return { ok: true };
}

export async function setContactConsentAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = setContactConsentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  try {
    await setContactConsent(parsed.data.id, parsed.data);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not update" };
  }
  await logAdminAction({
    action: "contact.consent_changed",
    entity: "marketing_contact",
    entityId: parsed.data.id,
    summary: parsed.data.isOptedIn ? "Opted in" : "Opted out",
  });
  revalidatePath("/admin/contacts");
  return { ok: true };
}

export async function setContactStatusAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = setContactStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  await setContactStatus(parsed.data.id, parsed.data.status);
  await logAdminAction({
    action: "contact.status_changed",
    entity: "marketing_contact",
    entityId: parsed.data.id,
    summary: `Status set to ${parsed.data.status}`,
  });
  revalidatePath("/admin/contacts");
  return { ok: true };
}
