import { notFound } from "next/navigation";
import {
  getLead,
  listLeadTimeline,
  listFollowUpsForLead,
  listStaff,
  listCommunicationAccounts,
} from "@/lib/queries/service";
import { getInstantMatches } from "@/lib/queries/property-matching";
import { listAiDrafts } from "@/lib/queries/ai-drafts";
import { listSavedReplies } from "@/lib/queries/quick-replies";
import { fetchAvailabilityProperties, isAvailabilityDeskConfigured } from "@/lib/data/availability-desk";
import { buildSiteListingMatcher } from "@/lib/availability-site-match";
import { getVillas } from "@/lib/data/villas";
import { LeadDetailView } from "./lead-detail-view";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `Query ${id.slice(0, 8)} · Admin` };
}

export default async function QueryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const lead = await getLead(id);
  if (!lead) notFound();

  // Instant, DB-only candidates — the live Airbnb lookup can take several
  // seconds, so it never runs on page load; staff trigger it explicitly via
  // the "Check availability" button (see live-availability/route.ts).
  const matchResult = getInstantMatches(lead);

  // Matching Properties' search now mirrors /admin/availability's own
  // Desk-wide search exactly (same property-type/location taxonomy, same
  // candidate pool) — this is a cheap metadata call (~80ms, no live Airbnb
  // lookup), safe on every page load, same as that page does.
  const deskConfigured = isAvailabilityDeskConfigured();
  const availabilityProperties = deskConfigured ? await fetchAvailabilityProperties() : [];
  const availabilityPropertyTypes = Array.from(new Set(availabilityProperties.map((p) => p.property_type))).sort(
    (a, b) => {
      const na = parseInt(a, 10);
      const nb = parseInt(b, 10);
      if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
      return a.localeCompare(b);
    },
  );
  const availabilityLocations = Array.from(
    new Set(availabilityProperties.map((p) => p.location).filter((l): l is string => !!l)),
  ).sort((a, b) => a.localeCompare(b));
  const matchSiteListing = await buildSiteListingMatcher();
  const publicSlugs = new Set(getVillas().map((v) => v.slug));
  const websiteSlugById: Record<number, string> = {};
  for (const p of availabilityProperties) {
    const match = matchSiteListing(p);
    if (match && publicSlugs.has(match.slug)) websiteSlugById[p.id] = match.slug;
  }

  const [timeline, followUps, staffList, accounts, aiDrafts, savedReplies] = await Promise.all([
    listLeadTimeline(id),
    listFollowUpsForLead(id),
    listStaff(),
    listCommunicationAccounts(),
    listAiDrafts(id),
    listSavedReplies(),
  ]);

  return (
    <LeadDetailView
      lead={lead}
      timeline={timeline}
      followUps={followUps}
      staff={staffList.filter((s) => s.isActive).map((s) => ({ id: s.id, name: s.name }))}
      accounts={accounts
        .filter((a) => a.isActive)
        .map((a) => ({ id: a.id, name: a.name, kind: a.kind }))}
      matches={matchResult.matches}
      aiDrafts={aiDrafts}
      savedReplies={savedReplies}
      availabilityConfigured={deskConfigured}
      availabilityPropertyTypes={availabilityPropertyTypes}
      availabilityLocations={availabilityLocations}
      websiteSlugById={websiteSlugById}
    />
  );
}
