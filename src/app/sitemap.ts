import fs from "fs";
import path from "path";
import type { MetadataRoute } from "next";
import { getVillas, getHotels, getHostels } from "@/lib/data/villas";
import { propertyPath } from "@/lib/property-url";
import { getAllDestinations } from "@/lib/data/locations";
import { collections } from "@/lib/data/collections";
import {
  getPublishedExperiences,
  getExperiencesByCity,
  getExperienceCities,
  experienceHref,
} from "@/lib/data/experiences";
import { getPublishedArticles } from "@/lib/data/journal";
import { getEnabledCategories } from "@/lib/data/journal-categories";
import { getEnabledJournalDestinations } from "@/lib/data/journal-destinations";

// No dynamic API (cookies/session) is used below, so Next would otherwise
// cache this route's output at build time and never regenerate it —
// villas added/renamed/removed by admins after a deploy would keep showing
// up (or 404) here until the next full rebuild. Force per-request rendering
// so it always reflects the live data/villas.json.
export const dynamic = "force-dynamic";

const SITE = "https://earthystays.com";

/** Falls back to `now` (first build, or the file missing) rather than
 *  throwing — mtime is a best-effort signal, not a guarantee. */
function fileLastModified(relativePath: string): Date {
  try {
    return fs.statSync(path.join(process.cwd(), relativePath)).mtime;
  } catch {
    return new Date();
  }
}

/** Most recent `updatedAt` among a set of records; `now` when the set is
 *  empty or none carry a timestamp. Always a real content signal, never a
 *  build-time stamp dressed up as one. */
function latestUpdatedAt(records: Array<{ updatedAt?: string }>): Date {
  const times = records
    .map((r) => (r.updatedAt ? new Date(r.updatedAt).getTime() : NaN))
    .filter((t) => !Number.isNaN(t));
  return times.length > 0 ? new Date(Math.max(...times)) : new Date();
}

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  // villas.json / locations.ts / collections.ts have no per-record
  // timestamp, so the source file's own mtime is the best available signal
  // for "this content last changed at" — far better than every page sharing
  // the build time, though still coarser than a true per-record updatedAt.
  const villaLastModified = fileLastModified("data/villas.json");
  // Admin-added states/cities (see lib/data/locations.ts getAllDestinations)
  // live in data/admin-locations.json, not the seed file — take whichever
  // changed more recently so an admin edit still bumps this date.
  const locationsLastModified = new Date(
    Math.max(
      fileLastModified("src/lib/data/locations.ts").getTime(),
      fileLastModified("data/admin-locations.json").getTime(),
    ),
  );
  const collectionsLastModified = fileLastModified("src/lib/data/collections.ts");

  const experiences = getPublishedExperiences();
  const articles = getPublishedArticles();

  // changeFrequency and priority are both intentionally omitted — Google
  // has said for years it ignores them, and they were masking the fact
  // that lastModified wasn't a real signal either.
  const staticPages: MetadataRoute.Sitemap = [
    { url: SITE, lastModified: now },
    { url: `${SITE}/villas`, lastModified: villaLastModified },
    { url: `${SITE}/apartments`, lastModified: villaLastModified },
    // Only advertise the hotels/hostels indexes once at least one is live.
    ...(getHotels().length > 0 ? [{ url: `${SITE}/hotels`, lastModified: villaLastModified }] : []),
    ...(getHostels().length > 0 ? [{ url: `${SITE}/hostels`, lastModified: villaLastModified }] : []),
    { url: `${SITE}/locations`, lastModified: locationsLastModified },
    { url: `${SITE}/collections`, lastModified: collectionsLastModified },
    { url: `${SITE}/experiences`, lastModified: latestUpdatedAt(experiences) },
    // No data-layer "last edited" signal exists for these two — they're
    // hand-written marketing pages with no CMS record behind them.
    { url: `${SITE}/about`, lastModified: now },
    { url: `${SITE}/partner`, lastModified: now },
  ];

  // Destination tiers (/hotels/goa, /hostels/goa) — only for destinations that
  // actually hold inventory, so we never advertise a page that 404s.
  const destinationTierPages: MetadataRoute.Sitemap = [
    ...new Set(getHotels().map((h) => `${SITE}/hotels/${h.destinationSlug}`)),
    ...new Set(getHostels().map((h) => `${SITE}/hostels/${h.destinationSlug}`)),
  ].map((url) => ({ url, lastModified: villaLastModified }));

  const villaPages: MetadataRoute.Sitemap = getVillas().map((v) => ({
    // Hotels & hostels use their own canonical /hotels|/hostels URLs.
    url: `${SITE}${propertyPath(v)}`,
    lastModified: villaLastModified,
  }));

  // getAllDestinations() merges the seed states/cities with whatever
  // admins have added via /admin/locations (data/admin-locations.json) —
  // using the raw seed array here silently dropped admin-added
  // destinations from the sitemap even though their pages render fine.
  const allDestinations = getAllDestinations();

  const statePages: MetadataRoute.Sitemap = allDestinations.map((d) => ({
    url: `${SITE}/locations/${d.slug}`,
    lastModified: locationsLastModified,
  }));

  const cityPages: MetadataRoute.Sitemap = allDestinations.flatMap((d) =>
    d.cities.map((c) => ({
      url: `${SITE}/locations/${d.slug}/${c.slug}`,
      lastModified: locationsLastModified,
    })),
  );

  const colPages: MetadataRoute.Sitemap = collections.map((c) => ({
    url: `${SITE}/collections/${c.slug}`,
    lastModified: collectionsLastModified,
  }));

  const expCityPages: MetadataRoute.Sitemap = getExperienceCities().map((c) => ({
    url: `${SITE}/experiences/${c.slug}`,
    lastModified: latestUpdatedAt(getExperiencesByCity(c.slug)),
  }));

  const expPages: MetadataRoute.Sitemap = experiences.map((e) => ({
    url: `${SITE}${experienceHref(e)}`,
    lastModified: e.updatedAt ? new Date(e.updatedAt) : now,
  }));

  const journalStatic: MetadataRoute.Sitemap = [
    { url: `${SITE}/journal`, lastModified: latestUpdatedAt(articles) },
  ];

  const journalCategoryPages: MetadataRoute.Sitemap = getEnabledCategories().map((c) => ({
    url: `${SITE}/journal/category/${c.slug}`,
    lastModified: latestUpdatedAt(articles.filter((a) => a.categorySlug === c.slug)),
  }));

  const journalDestPages: MetadataRoute.Sitemap = getEnabledJournalDestinations().map((d) => ({
    url: `${SITE}/journal/destination/${d.slug}`,
    lastModified: latestUpdatedAt(articles.filter((a) => a.destinationSlug === d.slug)),
  }));

  const journalArticlePages: MetadataRoute.Sitemap = articles.map((a) => ({
    url: `${SITE}/journal/${a.slug}`,
    lastModified: a.updatedAt ? new Date(a.updatedAt) : now,
  }));

  return [
    ...staticPages,
    ...destinationTierPages,
    ...villaPages,
    ...statePages,
    ...cityPages,
    ...colPages,
    ...expCityPages,
    ...expPages,
    ...journalStatic,
    ...journalCategoryPages,
    ...journalDestPages,
    ...journalArticlePages,
  ];
}
