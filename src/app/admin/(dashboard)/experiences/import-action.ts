"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-audit";
import type { Experience } from "@/lib/types";
import { readExperiences, saveExperiences } from "@/lib/data/experiences";
import { downloadImageToUploads, importListingFromUrl } from "@/lib/listing-import";
import { slugify } from "@/lib/slug";

const CATEGORY_HINTS: [string, RegExp][] = [
  ["cooking", /cook|chef|kitchen|recipe/i],
  ["food", /food|taste|tasting|bakery|feni|brew|dinner|breakfast/i],
  ["cycling", /cycl|bike/i],
  ["water-sports", /kayak|surf|sail|dolphin|cruise|boat|snorkel|dive/i],
  ["adventure", /trek|hike|climb|jump|waterfall/i],
  ["wellness", /yoga|spa|meditat|wellness|massage/i],
  ["photography", /photo/i],
  ["wildlife", /bird|wildlife|safari/i],
  ["nature", /farm|nature|forest|island|beach/i],
  ["workshop", /workshop|craft|pottery|class/i],
  ["culture", /heritage|history|culture|walk|lanes|quarter|temple|church/i],
];

/** Remove host/brand wording so the listing reads as an Earthy Stays one. */
function clean(s: string): string {
  return s
    .replace(/\bhosted by [^.\n]+/gi, "")
    // Airbnb descriptions often end "... facts on <Host Brand>'s Walk!" — drop that tail.
    .replace(/\s+on\s+[A-Z][^.!]*[.!]?$/, ".")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Paste an Airbnb (or other) experience URL → create a DRAFT experience.
 * Airbnb often blocks plain server fetches; when it does we return a clear
 * error and the admin can add the experience by hand.
 */
export async function importExperienceAction(
  formData: FormData,
): Promise<{ ok: true; slug: string; warnings: string[] } | { ok: false; error: string }> {
  await requireAdmin();
  const url = String(formData.get("url") ?? "").trim();
  if (!url) return { ok: false, error: "Paste an experience URL." };

  const result = await importListingFromUrl(url);
  if (!result.ok) return { ok: false, error: result.error };
  const data = result.data;
  const warnings: string[] = [];

  // Airbnb puts the rating in the title: "Name · ★4.94"
  let name = clean(data.name ?? "");
  if (!name) return { ok: false, error: "Could not read an experience name from that page." };
  name = name.slice(0, 120);

  const text = `${name} ${data.description ?? ""}`;
  const category = CATEGORY_HINTS.find(([, re]) => re.test(text))?.[0] ?? "culture";

  const images: { src: string; alt: string }[] = [];
  for (const src of data.imageUrls.slice(0, 6)) {
    const dl = await downloadImageToUploads(src);
    if (dl.ok) images.push({ src: dl.path, alt: name });
    else warnings.push("An image could not be downloaded.");
  }
  if (images.length === 0) {
    return {
      ok: false,
      error: "Found the experience but could not download any photo. Add it by hand instead.",
    };
  }

  const list = await readExperiences();
  const base = slugify(name) || `experience-${Date.now().toString(36)}`;
  let slug = base;
  let n = 2;
  while (list.some((e) => e.slug === slug)) slug = `${base}-${n++}`;

  const description = clean(data.description ?? "");
  const now = new Date().toISOString();
  const exp: Experience = {
    slug,
    name,
    blurb: description.split(/(?<=[.!?])\s/)[0]?.slice(0, 160) ?? "",
    image: images[0],
    status: "draft",
    category,
    citySlug: "goa",
    city: data.city ?? "Goa",
    state: data.state ?? "Goa",
    country: "India",
    overview: description,
    shortDescription: description.slice(0, 160),
    currency: "INR",
    rating: data.rating,
    reviewCount: data.reviewCount,
    gallery: images.map((i) => ({ ...i, category: "places" })),
    createdAt: now,
    updatedAt: now,
  };
  list.unshift(exp);
  await saveExperiences(list);
  await logAdminAction({
    action: "experience.created",
    entity: "experience",
    entityId: slug,
    summary: `Experience imported from ${data.platform}: ${name}`,
  });
  revalidatePath("/admin/experiences");
  revalidatePath("/experiences");
  warnings.push("Price, duration, meeting point and itinerary need filling in.");
  return { ok: true, slug, warnings };
}
