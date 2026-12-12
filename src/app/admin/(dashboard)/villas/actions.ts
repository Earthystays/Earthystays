"use server";

import { requireAdmin } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-audit";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readJson, writeJson } from "@/lib/storage";
import type { Villa } from "@/lib/types";
import { getDb } from "@/db/client";
import { setPropertyBookable } from "@/lib/booking/eligibility";

type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * The villa edit page's "Bookable in Admin Bookings" toggle. Touches ONLY
 * properties.is_bookable (Postgres) — never data/villas.json, never the
 * 7-step wizard's save path. See src/lib/booking/eligibility.ts for why a
 * missing properties row is a hard error, not an auto-create.
 */
export async function setPropertyBookableAction(slug: string, enabled: boolean): Promise<ActionResult> {
  await requireAdmin();
  try {
    await setPropertyBookable(getDb(), slug, enabled);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }

  await logAdminAction({
    action: "property.bookable_changed",
    entity: "villa",
    entityId: slug,
    summary: `Property ${slug} ${enabled ? "enabled" : "disabled"} for Admin Bookings`,
  });
  revalidatePath(`/admin/villas/${slug}/edit`);
  return { ok: true };
}

export async function deleteVilla(slug: string): Promise<void> {
  await requireAdmin();
  // 1. Remove from admin-added overrides
  const list = await readJson<Villa[]>("villas.json", []);
  const filtered = list.filter((v) => v.slug !== slug);
  await writeJson("villas.json", filtered);

  // 2. Record the slug as deleted so bundled SEED villas with this slug
  //    don't reappear on the next page load. (Idempotent — re-deleting an
  //    already-deleted slug is a no-op.)
  const deleted = await readJson<string[]>("deleted-villas.json", []);
  if (!deleted.includes(slug)) {
    deleted.push(slug);
    await writeJson("deleted-villas.json", deleted);
  }

  await logAdminAction({
    action: "property.deleted",
    entity: "villa",
    entityId: slug,
    summary: `Property deleted: ${slug}`,
  });

  revalidatePath("/admin/villas");
  revalidatePath("/villas");
  revalidatePath("/apartments");
  revalidatePath(`/villas/${slug}`);
  revalidatePath("/");
  redirect("/admin/villas?deleted=" + encodeURIComponent(slug));
}
