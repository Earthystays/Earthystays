"use server";

import { requireAdmin } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-audit";
import { revalidatePath } from "next/cache";
import { readJson, writeJson } from "@/lib/storage";
import type { InquiryStatus, StoredInquiry } from "@/app/api/inquiries/route";

const FILE = "inquiries.json";

export async function updateInquiryStatus(
  id: string,
  status: InquiryStatus,
): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();
  const list = await readJson<StoredInquiry[]>(FILE, []);
  const idx = list.findIndex((q) => q.id === id);
  if (idx < 0) return { ok: false, error: "Not found" };
  list[idx] = { ...list[idx], status, updatedAt: new Date().toISOString() };
  await writeJson(FILE, list);
  await logAdminAction({
    action: "inquiry.status_changed",
    entity: "inquiry",
    entityId: id,
    summary: `Inquiry status set to ${status}`,
  });
  revalidatePath("/admin/inquiries");
  return { ok: true };
}

export async function updateInquiryStatusBulk(
  ids: string[],
  status: InquiryStatus,
): Promise<{ ok: boolean; updated: number; error?: string }> {
  await requireAdmin();
  if (ids.length === 0) return { ok: true, updated: 0 };
  const idSet = new Set(ids);
  const list = await readJson<StoredInquiry[]>(FILE, []);
  const now = new Date().toISOString();
  let updated = 0;
  const next = list.map((q) => {
    if (!idSet.has(q.id)) return q;
    updated++;
    return { ...q, status, updatedAt: now };
  });
  if (updated === 0) return { ok: false, updated: 0, error: "Not found" };
  await writeJson(FILE, next);
  await logAdminAction({
    action: "inquiry.status_changed",
    entity: "inquiry",
    entityId: ids.join(","),
    summary: `${updated} inquir${updated === 1 ? "y" : "ies"} set to ${status}`,
  });
  revalidatePath("/admin/inquiries");
  return { ok: true, updated };
}

export async function saveInquiryNote(
  id: string,
  note: string,
): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();
  const list = await readJson<StoredInquiry[]>(FILE, []);
  const idx = list.findIndex((q) => q.id === id);
  if (idx < 0) return { ok: false, error: "Not found" };
  list[idx] = {
    ...list[idx],
    note: note.trim() || undefined,
    updatedAt: new Date().toISOString(),
  };
  await writeJson(FILE, list);
  await logAdminAction({
    action: "inquiry.note_saved",
    entity: "inquiry",
    entityId: id,
    summary: "Inquiry note updated",
  });
  revalidatePath("/admin/inquiries");
  return { ok: true };
}
