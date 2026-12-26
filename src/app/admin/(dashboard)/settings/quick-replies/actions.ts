"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-audit";
import { createSavedReply, updateSavedReply, deleteSavedReply } from "@/lib/queries/quick-replies";
import { createSavedReplySchema, updateSavedReplySchema } from "@/lib/queries/validation";

type ActionResult = { ok: true } | { ok: false; error?: string };

export async function createSavedReplyAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = createSavedReplySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const row = await createSavedReply(parsed.data);
  await logAdminAction({
    action: "saved_reply.created",
    entity: "saved_reply",
    entityId: row.id,
    summary: `Quick reply "${row.title}" added`,
  });
  revalidatePath("/admin/settings/quick-replies");
  return { ok: true };
}

export async function updateSavedReplyAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = updateSavedReplySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { id, ...rest } = parsed.data;
  try {
    await updateSavedReply(id, rest);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not update" };
  }
  await logAdminAction({
    action: "saved_reply.edited",
    entity: "saved_reply",
    entityId: id,
    summary: "Quick reply updated",
  });
  revalidatePath("/admin/settings/quick-replies");
  return { ok: true };
}

export async function deleteSavedReplyAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  await deleteSavedReply(id);
  await logAdminAction({
    action: "saved_reply.deleted",
    entity: "saved_reply",
    entityId: id,
    summary: "Quick reply deleted",
  });
  revalidatePath("/admin/settings/quick-replies");
  return { ok: true };
}
