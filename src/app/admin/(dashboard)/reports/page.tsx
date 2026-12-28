import { getEnquiryReport, type GroupCount } from "@/lib/queries/reports";
import { paiseToRupees } from "@/db/schema";
import { ReportsDateRangeFilter } from "./date-range-filter";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reports · Admin" };

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_SHORT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short" });
const RUPEE_FMT = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

type SearchParams = { range?: string; from?: string; to?: string };

function resolveRange(sp: SearchParams): { from?: Date; to?: Date; range: string; from_?: string; to_?: string; footnote: string } {
  const now = new Date();
  if (sp.range === "7" || sp.range === "90") {
    const days = Number(sp.range);
    return {
      from: new Date(now.getTime() - (days - 1) * DAY_MS),
      to: now,
      range: sp.range,
      footnote: `Last ${days} days`,
    };
  }
  if (sp.range === "custom" && sp.from && sp.to) {
    const from = new Date(`${sp.from}T00:00:00`);
    const to = new Date(`${sp.to}T23:59:59.999`);
    if (!isNaN(from.getTime()) && !isNaN(to.getTime()) && from <= to) {
      return {
        from,
        to,
        range: "custom",
        from_: sp.from,
        to_: sp.to,
        footnote: `${MONTH_SHORT.format(from)} – ${MONTH_SHORT.format(to)}`,
      };
    }
  }
  return {
    from: new Date(now.getTime() - 29 * DAY_MS),
    to: now,
    range: "30",
    footnote: "Last 30 days",
  };
}

function exportHref(section: string, from?: Date, to?: Date): string {
  const p = new URLSearchParams({ section });
  if (from) p.set("from", from.toISOString().slice(0, 10));
  if (to) p.set("to", to.toISOString().slice(0, 10));
  return `/api/admin/reports/export?${p.toString()}`;
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { from, to, range, from_, to_, footnote } = resolveRange(sp);
  const report = await getEnquiryReport({ from, to });

  return (
    <div className="grid min-w-0">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="admin-page-title">Reports</h1>
          <p className="admin-subtitle mt-3">Built entirely from recorded database activity — nothing here is estimated or fabricated.</p>
        </div>
        <ReportsDateRangeFilter range={range} from={from_} to={to_} label={footnote} />
      </header>

      {/* KPI row */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <KpiCard label="Total enquiries" value={String(report.totalLeads)} footnote={footnote} />
        <KpiCard label="Conversion rate" value={`${report.conversionRate}%`} footnote="Booked ÷ total" />
        <KpiCard
          label="Avg. response time"
          value={report.avgResponseTimeHours !== null ? `${report.avgResponseTimeHours}h` : "—"}
          footnote={
            report.avgResponseSampleSize > 0
              ? `Based on ${report.avgResponseSampleSize} enquiries with staff-logged activity`
              : "No staff-logged activity yet"
          }
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <BarSection title="Enquiries by source" groups={report.totalBySource} exportHref={exportHref("total_by_source", from, to)} />
        <BarSection title="Enquiries by WhatsApp number" groups={report.byWhatsAppNumber} exportHref={exportHref("by_whatsapp_number", from, to)} />
        <BarSection title="Enquiries by staff" groups={report.byStaff} exportHref={exportHref("by_staff", from, to)} />
        <BarSection title="Enquiries by location" groups={report.byLocation} exportHref={exportHref("by_location", from, to)} />
        <BarSection title="Enquiries by property type" groups={report.byPropertyType} exportHref={exportHref("by_property_type", from, to)} />
        <BarSection title="Enquiries by budget" groups={report.byBudget} exportHref={exportHref("by_budget", from, to)} />
      </div>

      {/* Booking conversion by source */}
      <Section title="Booking conversion by source" exportHref={exportHref("booking_conversion_by_source", from, to)}>
        {report.bookingConversionBySource.length === 0 ? (
          <EmptyRow />
        ) : (
          <Table headers={["Source", "Leads", "Booked", "Conversion"]}>
            {report.bookingConversionBySource.map((g) => (
              <tr key={g.channel} className="border-b border-[hsl(38_18%_94%)] last:border-0">
                <td className="px-4 py-2.5 text-[13px] text-[#2A2A2A]">{g.label}</td>
                <td className="admin-numeric px-4 py-2.5 text-[13px]">{g.leadCount}</td>
                <td className="admin-numeric px-4 py-2.5 text-[13px]">{g.bookedCount}</td>
                <td className="admin-numeric px-4 py-2.5 text-[13px] font-medium text-[#3E6B4C]">{g.rate}%</td>
              </tr>
            ))}
          </Table>
        )}
      </Section>

      {/* Staff workload & performance — label-based (assigned-to), not
          actor-based, since there's no per-staff login in this app yet. */}
      <Section
        title="Staff workload & performance"
        caveat="Open leads reflects right now, regardless of date range; the rest reflects the range above."
        exportHref={exportHref("staff_performance", from, to)}
      >
        {report.staffPerformance.length === 0 ? (
          <EmptyRow />
        ) : (
          <Table headers={["Staff", "Open leads", "Leads in range", "Booked", "Conversion", "Avg response"]}>
            {report.staffPerformance.map((s) => (
              <tr key={s.staffId} className="border-b border-[hsl(38_18%_94%)] last:border-0">
                <td className="px-4 py-2.5 text-[13px] text-[#2A2A2A]">{s.name}</td>
                <td className="admin-numeric px-4 py-2.5 text-[13px]">{s.openLeads}</td>
                <td className="admin-numeric px-4 py-2.5 text-[13px]">{s.totalLeadsInRange}</td>
                <td className="admin-numeric px-4 py-2.5 text-[13px]">{s.bookedInRange}</td>
                <td className="admin-numeric px-4 py-2.5 text-[13px] font-medium text-[#3E6B4C]">{s.conversionRate}%</td>
                <td className="admin-numeric px-4 py-2.5 text-[13px]">
                  {s.avgResponseTimeHours !== null ? `${s.avgResponseTimeHours}h` : "—"}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Section>

      {/* Lost reasons */}
      <Section
        title="Lost enquiry reasons"
        exportHref={exportHref("lost_reasons", from, to)}
        caveat="Based on the optional note staff add when marking an enquiry Lost — not every lost enquiry has one."
      >
        {report.lostReasons.length === 0 ? (
          <EmptyRow />
        ) : (
          <Table headers={["Reason", "Count"]}>
            {report.lostReasons.map((g) => (
              <tr key={g.key} className="border-b border-[hsl(38_18%_94%)] last:border-0">
                <td className="px-4 py-2.5 text-[13px] text-[#2A2A2A]">{g.label}</td>
                <td className="admin-numeric px-4 py-2.5 text-[13px]">{g.count}</td>
              </tr>
            ))}
          </Table>
        )}
      </Section>

      {/* Campaign performance */}
      <Section
        title="Broadcast campaign performance"
        exportHref={exportHref("campaign_performance", from, to)}
        caveat="Responses/bookings/revenue are manually recorded by staff — this app never tracks real delivery, open, or click data."
      >
        {report.campaignPerformance.length === 0 ? (
          <EmptyRow />
        ) : (
          <Table headers={["Campaign", "Channel", "Status", "Recipients", "Responses", "Bookings", "Revenue", "Response Rate"]}>
            {report.campaignPerformance.map((c) => (
              <tr key={c.id} className="border-b border-[hsl(38_18%_94%)] last:border-0">
                <td className="px-4 py-2.5 text-[13px] text-[#2A2A2A]">{c.name}</td>
                <td className="px-4 py-2.5 text-[13px] text-[#4A4235]">{c.channel}</td>
                <td className="px-4 py-2.5 text-[11px] uppercase text-[#8A8072]">{c.status.replace(/_/g, " ")}</td>
                <td className="admin-numeric px-4 py-2.5 text-[13px]">{c.recipientCount}</td>
                <td className="admin-numeric px-4 py-2.5 text-[13px]">{c.responses ?? "—"}</td>
                <td className="admin-numeric px-4 py-2.5 text-[13px]">{c.bookings ?? "—"}</td>
                <td className="admin-numeric px-4 py-2.5 text-[13px]">
                  {c.revenuePaise !== null ? RUPEE_FMT.format(paiseToRupees(c.revenuePaise)) : "—"}
                </td>
                <td className="admin-numeric px-4 py-2.5 text-[13px]">{c.responseRate !== null ? `${c.responseRate}%` : "—"}</td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
    </div>
  );
}

function KpiCard({ label, value, footnote }: { label: string; value: string; footnote: string }) {
  return (
    <div className="rounded-2xl border border-[hsl(38_18%_88%)] bg-white px-5 py-4">
      <p className="admin-numeric text-2xl font-semibold text-[#23211C]">{value}</p>
      <p className="mt-1 text-[12px] text-[#4A4235]">{label}</p>
      <p className="mt-0.5 text-[11px] text-[#A79E8E]">{footnote}</p>
    </div>
  );
}

function Section({
  title,
  exportHref,
  caveat,
  children,
}: {
  title: string;
  exportHref: string;
  caveat?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-6 min-w-0 overflow-hidden rounded-2xl border border-[hsl(38_18%_88%)] bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-[hsl(38_18%_92%)] px-5 py-3.5">
        <div>
          <h2 className="font-display text-base text-[#2A2A2A]">{title}</h2>
          {caveat && <p className="mt-0.5 text-[11px] text-[#A79E8E]">{caveat}</p>}
        </div>
        <a href={exportHref} className="shrink-0 rounded-full border border-[hsl(38_18%_88%)] px-3 py-1.5 text-[11px] font-medium text-[#4A4235] hover:bg-[hsl(38_30%_93%)]">
          Export CSV
        </a>
      </div>
      {children}
    </section>
  );
}

function BarSection({ title, groups, exportHref }: { title: string; groups: GroupCount[]; exportHref: string }) {
  const max = Math.max(1, ...groups.map((g) => g.count));
  return (
    <Section title={title} exportHref={exportHref}>
      {groups.length === 0 ? (
        <EmptyRow />
      ) : (
        <ul className="divide-y divide-[hsl(38_18%_94%)] px-5 py-3">
          {groups.map((g) => (
            <li key={g.key} className="py-2">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="truncate text-[#2A2A2A]">{g.label}</span>
                <span className="admin-numeric shrink-0 pl-3 font-medium text-[#4A4235]">{g.count}</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[hsl(38_30%_94%)]">
                <div className="h-full rounded-full bg-[#5D7050]" style={{ width: `${(g.count / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Table({ headers, children }: { headers: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="whitespace-nowrap border-b border-[hsl(38_18%_92%)] text-left text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#857B6C]">
            {headers.map((h) => (
              <th key={h} className="px-4 py-2.5">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function EmptyRow() {
  return <p className="px-5 py-8 text-center text-sm text-[#8A8072]">No data in this range yet.</p>;
}
