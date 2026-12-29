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
      availabilityCheck={matchResult.availabilityCheck}
      aiDrafts={aiDrafts}
      savedReplies={savedReplies}
    />
  );
}
