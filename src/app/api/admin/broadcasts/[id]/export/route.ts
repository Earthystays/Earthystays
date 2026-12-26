import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getCampaign, listCampaignRecipients } from "@/lib/queries/campaigns";

/**
 * CSV of a campaign's frozen recipient snapshot. Gated to APPROVED/COMPLETED
 * campaigns — exporting a list is a prep step for the official WhatsApp
 * Business app or Instagram, manually, never an automated broadcast by
 * itself (spec's own non-negotiable).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdminApi())) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const { id } = await params;

  const campaign = await getCampaign(id);
  if (!campaign) return new NextResponse("Not found", { status: 404 });
  if (campaign.status !== "APPROVED" && campaign.status !== "COMPLETED") {
    return new NextResponse("Campaign must be approved before exporting", { status: 400 });
  }

  const recipients = await listCampaignRecipients(id);
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const header = ["Name", "Phone"];
  const rows = recipients.map((r) => [r.name ?? "", r.phoneNormalized].map(escape).join(","));
  const csv = [header.map(escape).join(","), ...rows].join("\n");

  const filename = `earthystays-${campaign.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-recipients.csv`;
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
