import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getEnquiryReport, type DateRange } from "@/lib/queries/reports";
import { paiseToRupees } from "@/db/schema";

const SECTIONS = [
  "total_by_source",
  "by_whatsapp_number",
  "by_staff",
  "staff_performance",
  "by_location",
  "by_property_type",
  "by_budget",
  "booking_conversion_by_source",
  "lost_reasons",
  "campaign_performance",
] as const;
type Section = (typeof SECTIONS)[number];

function isSection(s: string | null): s is Section {
  return !!s && (SECTIONS as readonly string[]).includes(s);
}

function parseRange(searchParams: URLSearchParams): DateRange {
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  return {
    from: from ? new Date(`${from}T00:00:00`) : undefined,
    to: to ? new Date(`${to}T23:59:59.999`) : undefined,
  };
}

/** Same local escape()/header/Content-Disposition convention as
 *  /api/admin/inquiries/export and /api/admin/broadcasts/[id]/export. */
function escape(v: string): string {
  return `"${v.replace(/"/g, '""')}"`;
}

function toCsv(header: string[], rows: string[][]): string {
  return [header.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
}

export async function GET(request: Request) {
  if (!(await requireAdminApi())) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const section = searchParams.get("section");
  if (!isSection(section)) {
    return new NextResponse("Unknown report section", { status: 400 });
  }

  const report = await getEnquiryReport(parseRange(searchParams));

  let csv: string;
  switch (section) {
    case "total_by_source":
      csv = toCsv(["Label", "Count"], report.totalBySource.map((g) => [g.label, String(g.count)]));
      break;
    case "by_whatsapp_number":
      csv = toCsv(["Label", "Count"], report.byWhatsAppNumber.map((g) => [g.label, String(g.count)]));
      break;
    case "by_staff":
      csv = toCsv(["Label", "Count"], report.byStaff.map((g) => [g.label, String(g.count)]));
      break;
    case "staff_performance":
      csv = toCsv(
        ["Staff", "Open leads", "Leads in range", "Booked in range", "Conversion %", "Avg response (hours)"],
        report.staffPerformance.map((s) => [
          s.name,
          String(s.openLeads),
          String(s.totalLeadsInRange),
          String(s.bookedInRange),
          String(s.conversionRate),
          s.avgResponseTimeHours !== null ? String(s.avgResponseTimeHours) : "—",
        ]),
      );
      break;
    case "by_location":
      csv = toCsv(["Label", "Count"], report.byLocation.map((g) => [g.label, String(g.count)]));
      break;
    case "by_property_type":
      csv = toCsv(["Label", "Count"], report.byPropertyType.map((g) => [g.label, String(g.count)]));
      break;
    case "by_budget":
      csv = toCsv(["Label", "Count"], report.byBudget.map((g) => [g.label, String(g.count)]));
      break;
    case "lost_reasons":
      csv = toCsv(["Reason", "Count"], report.lostReasons.map((g) => [g.label, String(g.count)]));
      break;
    case "booking_conversion_by_source":
      csv = toCsv(
        ["Source", "Leads", "Booked", "Conversion %"],
        report.bookingConversionBySource.map((g) => [g.label, String(g.leadCount), String(g.bookedCount), String(g.rate)]),
      );
      break;
    case "campaign_performance":
      csv = toCsv(
        ["Campaign", "Channel", "Status", "Recipients", "Responses", "Bookings", "Revenue (₹)", "Response Rate %"],
        report.campaignPerformance.map((c) => [
          c.name,
          c.channel,
          c.status,
          String(c.recipientCount),
          c.responses === null ? "" : String(c.responses),
          c.bookings === null ? "" : String(c.bookings),
          c.revenuePaise === null ? "" : String(paiseToRupees(c.revenuePaise)),
          c.responseRate === null ? "" : String(c.responseRate),
        ]),
      );
      break;
  }

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="earthystays-reports-${section}.csv"`,
    },
  });
}
