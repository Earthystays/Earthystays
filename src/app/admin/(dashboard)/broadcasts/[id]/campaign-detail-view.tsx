"use client";

import { useRef, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CampaignRow, CampaignRecipientRow } from "@/db/schema";
import { SEGMENT_DEFINITIONS } from "@/lib/queries/segment-definitions";
import {
  finalizeCampaignRecipientsAction,
  approveCampaignAction,
  markCampaignCompletedAction,
  recordCampaignResultsAction,
} from "../actions";

const STATUS_PILL: Record<string, string> = {
  DRAFT: "bg-[hsl(38_18%_92%)] text-[#8A8072]",
  PENDING_APPROVAL: "bg-[#F5E3CC] text-[#B36B1E]",
  APPROVED: "bg-[#D8E9DD] text-[#3E6B4C]",
  COMPLETED: "bg-[#EDE5F7] text-[#6B5091]",
  ARCHIVED: "bg-[hsl(38_18%_92%)] text-[#8A8072]",
};

function segmentLabel(key: string): string {
  if (key === "custom") return "Custom filter";
  return SEGMENT_DEFINITIONS.find((s) => s.key === key)?.label ?? key;
}

export function CampaignDetailView({
  campaign,
  sendingAccountName,
  recipients,
  liveAudienceCount,
}: {
  campaign: CampaignRow;
  sendingAccountName: string | null;
  recipients: CampaignRecipientRow[];
  liveAudienceCount: number;
}) {
  const [pending, start] = useTransition();
  const responsesRef = useRef<HTMLInputElement>(null);
  const bookingsRef = useRef<HTMLInputElement>(null);
  const revenueRef = useRef<HTMLInputElement>(null);

  const isFinalized = recipients.length > 0 || campaign.status !== "DRAFT";

  function finalize() {
    start(async () => {
      const res = await finalizeCampaignRecipientsAction(campaign.id);
      if (!res.ok) toast.error(res.error ?? "Could not finalize");
      else toast.success(`${res.count} eligible recipients finalized — request approval next`);
    });
  }

  function approve() {
    start(async () => {
      const res = await approveCampaignAction(campaign.id);
      if (!res.ok) toast.error(res.error ?? "Could not approve");
      else toast.success("Campaign approved — export is now available");
    });
  }

  function complete() {
    start(async () => {
      const res = await markCampaignCompletedAction(campaign.id);
      if (!res.ok) toast.error(res.error ?? "Could not mark completed");
      else toast.success("Marked completed");
    });
  }

  function saveResults() {
    start(async () => {
      const res = await recordCampaignResultsAction({
        id: campaign.id,
        responses: responsesRef.current?.value || undefined,
        bookings: bookingsRef.current?.value || undefined,
        revenueRupees: revenueRef.current?.value || undefined,
      });
      if (!res.ok) toast.error(res.error ?? "Could not save");
      else toast.success("Results saved");
    });
  }

  return (
    <div>
      <Link href="/admin/broadcasts" className="inline-flex items-center gap-1.5 text-xs text-[#8A8072] hover:text-[#4A4235]">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Broadcasts
      </Link>

      <header className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="admin-page-title">{campaign.name}</h1>
          <p className="admin-subtitle mt-1 capitalize">
            {campaign.channel} {sendingAccountName ? `· ${sendingAccountName}` : ""}
          </p>
        </div>
        <span className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-medium ${STATUS_PILL[campaign.status]}`}>
          {campaign.status.replace(/_/g, " ")}
        </span>
      </header>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="grid gap-5">
          <div className="rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-5">
            <h2 className="font-display text-base">Message</h2>
            {campaign.objective && <p className="mt-1 text-[11px] text-[#8A8072]">Objective: {campaign.objective}</p>}
            <p className="mt-3 whitespace-pre-wrap rounded-lg bg-[hsl(38_30%_97%)] p-3 text-xs text-[#2A2A2A]">{campaign.message}</p>
            {campaign.imageUrl && (
              <p className="mt-2 text-[11px] text-[#8A8072]">
                Image: <a href={campaign.imageUrl} target="_blank" rel="noopener noreferrer" className="text-[#6B5091] hover:underline">{campaign.imageUrl}</a>
              </p>
            )}
            {campaign.ctaText && (
              <p className="mt-1 text-[11px] text-[#8A8072]">
                CTA: {campaign.ctaText} {campaign.ctaUrl ? `→ ${campaign.ctaUrl}` : ""}
              </p>
            )}
            {campaign.scheduledDate && <p className="mt-1 text-[11px] text-[#8A8072]">Scheduled: {campaign.scheduledDate} (planning only)</p>}
          </div>

          <div className="rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-5">
            <h2 className="font-display text-base">Results</h2>
            <p className="mt-1 text-[11px] text-[#8A8072]">Manually recorded — this app never fabricates delivery, open, or click metrics.</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] text-[#8A8072]">Responses</label>
                <Input ref={responsesRef} type="number" defaultValue={campaign.manualResponsesCount ?? ""} className="mt-1 h-8 text-xs" />
              </div>
              <div>
                <label className="text-[11px] text-[#8A8072]">Bookings</label>
                <Input ref={bookingsRef} type="number" defaultValue={campaign.manualBookingsCount ?? ""} className="mt-1 h-8 text-xs" />
              </div>
              <div>
                <label className="text-[11px] text-[#8A8072]">Revenue (₹)</label>
                <Input
                  ref={revenueRef}
                  type="number"
                  defaultValue={campaign.manualRevenuePaise != null ? campaign.manualRevenuePaise / 100 : ""}
                  className="mt-1 h-8 text-xs"
                />
              </div>
            </div>
            <Button type="button" size="sm" className="mt-3" onClick={saveResults} disabled={pending}>
              Save results
            </Button>
          </div>
        </section>

        <section className="grid gap-5">
          <div className="rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-5">
            <h2 className="font-display text-base">Audience</h2>
            <p className="mt-1 text-[11px] text-[#8A8072]">{segmentLabel(campaign.audienceSegmentKey)}</p>

            <p className="admin-numeric mt-3 text-3xl font-semibold text-[#23211C]">
              {isFinalized ? recipients.length : liveAudienceCount}
            </p>
            <p className="text-[11px] text-[#8A8072]">
              {isFinalized ? "finalized, eligible recipients (frozen)" : "eligible right now — finalize to freeze this list"}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {campaign.status === "DRAFT" && (
                <Button type="button" size="sm" onClick={finalize} disabled={pending}>
                  Finalize &amp; request approval
                </Button>
              )}
              {campaign.status === "PENDING_APPROVAL" && (
                <Button type="button" size="sm" onClick={approve} disabled={pending}>
                  Approve
                </Button>
              )}
              {(campaign.status === "APPROVED" || campaign.status === "COMPLETED") && (
                <a
                  href={`/api/admin/broadcasts/${campaign.id}/export`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(38_18%_88%)] bg-white px-3 py-1.5 text-xs font-medium text-[#4A4235] hover:bg-[hsl(38_30%_93%)]"
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </a>
              )}
              {campaign.status === "APPROVED" && (
                <Button type="button" size="sm" variant="outline" onClick={complete} disabled={pending}>
                  Mark completed
                </Button>
              )}
            </div>

            {campaign.status === "APPROVED" && campaign.channel === "whatsapp" && (
              <p className="mt-3 text-[11px] text-[#8A8072]">
                Export the list, then send manually via the official WhatsApp Business app. This export is a prep step, not a broadcast list by itself.
              </p>
            )}

            {recipients.length > 0 && (
              <ul className="mt-4 max-h-64 space-y-1 overflow-y-auto border-t border-[hsl(38_18%_92%)] pt-3">
                {recipients.slice(0, 50).map((r) => (
                  <li key={r.id} className="admin-numeric text-[11px] text-[#4A4235]">
                    {r.name || "—"} · {r.phoneNormalized}
                  </li>
                ))}
                {recipients.length > 50 && <li className="text-[11px] text-[#8A8072]">…and {recipients.length - 50} more</li>}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
