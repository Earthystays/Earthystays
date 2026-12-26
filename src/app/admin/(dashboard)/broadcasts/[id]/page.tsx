import { notFound } from "next/navigation";
import { getCampaign, listCampaignRecipients } from "@/lib/queries/campaigns";
import { resolveSegment } from "@/lib/queries/segments";
import { listCommunicationAccounts } from "@/lib/queries/service";
import type { CustomFilter } from "@/lib/queries/segment-definitions";
import { CampaignDetailView } from "./campaign-detail-view";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `Campaign ${id.slice(0, 8)} · Admin` };
}

export default async function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const campaign = await getCampaign(id);
  if (!campaign) notFound();

  const [accounts, recipients, liveAudience] = await Promise.all([
    listCommunicationAccounts(),
    listCampaignRecipients(id),
    // Live preview of who WOULD be included right now — only meaningful
    // before finalizing; the frozen `recipients` list is the real audience
    // once finalized.
    resolveSegment(
      campaign.audienceSegmentKey as Parameters<typeof resolveSegment>[0],
      (campaign.customFilterJson as CustomFilter | null) ?? undefined,
    ),
  ]);

  const sendingAccount = accounts.find((a) => a.id === campaign.sendingAccountId);

  return (
    <CampaignDetailView
      campaign={campaign}
      sendingAccountName={sendingAccount?.name ?? null}
      recipients={recipients}
      liveAudienceCount={liveAudience.length}
    />
  );
}
