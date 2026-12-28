import Link from "next/link";
import { ListPlus, Inbox, Search } from "lucide-react";
import { listLeads, listStaff, listCommunicationAccounts, listFollowUps } from "@/lib/queries/service";
import { todayIST } from "@/lib/booking/dashboard";
import { LeadStatusControl } from "./status-control";
import { LeadAssignControl } from "./assign-control";
import {
  STATUS_ORDER,
  STATUS_LABEL,
  STATUS_DOT,
  CHANNELS,
  CHANNEL_LABEL,
  type LeadStatus,
  type LeadChannel,
} from "./lead-meta";

export const dynamic = "force-dynamic";
export const metadata = { title: "Queries · Admin" };

const DATE_SHORT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short" });

/** Same visual language as the dedicated Follow-ups page's bucket colors —
 *  overdue reads as urgent, today as a heads-up, upcoming as routine. */
function followUpTone(dueAt: string, today: string): string {
  if (dueAt < today) return "text-[#B84A45]";
  if (dueAt === today) return "text-[#B36B1E]";
  return "text-[#8A8072]";
}

function NextFollowUp({ dueAt, today }: { dueAt?: string; today: string }) {
  if (!dueAt) return null;
  return (
    <span className={`admin-numeric ${followUpTone(dueAt, today)}`}>
      Follow up {DATE_SHORT.format(new Date(dueAt))}
    </span>
  );
}

function relativeTime(d: Date): string {
  const mins = Math.max(1, Math.round((Date.now() - d.getTime()) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return `${Math.round(days / 7)}w ago`;
}

function isStatus(s?: string): s is LeadStatus {
  return !!s && (STATUS_ORDER as string[]).includes(s);
}
function isChannel(s?: string): s is LeadChannel {
  return !!s && (CHANNELS as string[]).includes(s);
}

type SearchParams = Promise<{ status?: string; channel?: string; staff?: string; q?: string }>;

export default async function QueriesPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const statusFilter = isStatus(sp.status) ? sp.status : undefined;
  const channelFilter = isChannel(sp.channel) ? sp.channel : undefined;
  const staffFilter = sp.staff;
  const q = sp.q?.trim().toLowerCase();

  const [leads, staffList, accounts, followUps] = await Promise.all([
    listLeads(),
    listStaff(),
    listCommunicationAccounts(),
    listFollowUps(),
  ]);

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const activeStaffOptions = staffList.filter((s) => s.isActive).map((s) => ({ id: s.id, name: s.name }));

  // Soonest open (not-completed) follow-up per lead — lets staff see "what's
  // next" right from the list instead of needing a trip to /follow-ups.
  const today = todayIST();
  const nextFollowUpByLead = new Map<string, string>();
  for (const f of followUps) {
    if (f.isCompleted) continue;
    const existing = nextFollowUpByLead.get(f.leadId);
    if (!existing || f.dueAt < existing) nextFollowUpByLead.set(f.leadId, f.dueAt);
  }

  const countFor = (s: LeadStatus) => leads.filter((l) => l.status === s).length;
  const converted = countFor("BOOKED");
  const conversionRate = leads.length > 0 ? Math.round((converted / leads.length) * 1000) / 10 : 0;

  const visible = leads.filter((l) => {
    if (statusFilter && l.status !== statusFilter) return false;
    if (channelFilter && l.channel !== channelFilter) return false;
    if (staffFilter && l.assignedStaffId !== staffFilter) return false;
    if (q) {
      const haystack = [l.guestName, l.phone, l.email, l.leadNumber].filter(Boolean).join(" ").toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  function filterHref(patch: { status?: string; channel?: string; staff?: string }) {
    const p = new URLSearchParams();
    const status = "status" in patch ? patch.status : statusFilter;
    const channel = "channel" in patch ? patch.channel : channelFilter;
    const staff = "staff" in patch ? patch.staff : staffFilter;
    if (status) p.set("status", status);
    if (channel) p.set("channel", channel);
    if (staff) p.set("staff", staff);
    const qs = p.toString();
    return `/admin/queries${qs ? `?${qs}` : ""}`;
  }

  return (
    <div className="grid min-w-0">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="admin-page-title">Queries</h1>
          <p className="admin-subtitle mt-3">
            <span className="admin-numeric font-semibold text-[#23211C]">{leads.length}</span> total ·{" "}
            <span className="admin-numeric font-semibold text-[#3E6B4C]">{conversionRate}%</span> conversion
          </p>
        </div>
        <Link
          href="/admin/queries/new"
          className="inline-flex items-center gap-2 rounded-full bg-[#3E4A3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#2F3A2D]"
        >
          <ListPlus className="h-3.5 w-3.5" />
          Add Enquiry
        </Link>
      </header>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {STATUS_ORDER.map((s) => (
          <div key={s} className="rounded-xl border border-[hsl(38_18%_88%)] bg-white px-4 py-3">
            <p className="admin-numeric text-2xl font-semibold text-[#23211C]">{countFor(s)}</p>
            <p className="mt-1 flex items-center gap-1.5 text-[11px] text-[#8A8072]">
              <span className={`inline-block h-1.5 w-1.5 rounded-full ${STATUS_DOT[s]}`} />
              {STATUS_LABEL[s]}
            </p>
          </div>
        ))}
      </div>

      {/* Status filter */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <FilterTab label="All" count={leads.length} href={filterHref({ status: undefined })} active={!statusFilter} />
        {STATUS_ORDER.filter((s) => countFor(s) > 0 || statusFilter === s).map((s) => (
          <FilterTab
            key={s}
            label={STATUS_LABEL[s]}
            count={countFor(s)}
            dot={STATUS_DOT[s]}
            href={filterHref({ status: s })}
            active={statusFilter === s}
          />
        ))}
      </div>

      {/* Channel filter */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[10px] font-medium uppercase tracking-[0.14em] text-[#A79E8E]">Source</span>
        <SourceLink label="All" href={filterHref({ channel: undefined })} active={!channelFilter} />
        {CHANNELS.map((c) => (
          <SourceLink
            key={c}
            label={CHANNEL_LABEL[c]}
            href={filterHref({ channel: c })}
            active={channelFilter === c}
          />
        ))}
      </div>

      {/* Staff filter — the practical "my queries" substitute without a
          per-staff login: each person just clicks their own name. */}
      {activeStaffOptions.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] font-medium uppercase tracking-[0.14em] text-[#A79E8E]">Staff</span>
          <SourceLink label="All" href={filterHref({ staff: undefined })} active={!staffFilter} />
          {activeStaffOptions.map((s) => (
            <SourceLink
              key={s.id}
              label={s.name}
              href={filterHref({ staff: s.id })}
              active={staffFilter === s.id}
            />
          ))}
        </div>
      )}

      {/* Table */}
      <section className="mt-5 min-w-0 overflow-hidden rounded-2xl border border-[hsl(38_18%_88%)] bg-white">
        {visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
            {leads.length === 0 ? (
              <Inbox className="h-8 w-8 text-[#8A8072]" strokeWidth={1.5} />
            ) : (
              <Search className="h-8 w-8 text-[#8A8072]" strokeWidth={1.5} />
            )}
            <p className="text-sm text-[#8A8072]">
              {leads.length === 0
                ? "No queries yet — use “Add Enquiry” to log the first one."
                : "Nothing matches this filter."}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile: stacked cards — the desktop table's min-w-[920px]
                forced a horizontal scroll just to reach the guest name,
                right next to the Assign/Status controls, which made rows
                hard to tap reliably on a phone. Each card's name/details
                block is its own full-width link; Assign/Status stay outside
                it as separate controls below, so navigating never fights
                with using them. */}
            <ul className="divide-y divide-[hsl(38_18%_94%)] md:hidden">
              {visible.map((l) => {
                const account = l.communicationAccountId ? accountById.get(l.communicationAccountId) : undefined;
                const nights =
                  l.checkIn && l.checkOut
                    ? Math.max(0, Math.round((new Date(l.checkOut).getTime() - new Date(l.checkIn).getTime()) / 86400000))
                    : 0;
                return (
                  <li key={l.id}>
                    <Link href={`/admin/queries/${l.id}`} className="block px-4 py-3 active:bg-[hsl(38_30%_97%)]">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#2A2A2A]">{l.guestName}</p>
                          <p className="admin-numeric truncate text-[11px] text-[#8A8072]">
                            {l.phone} <span className="text-[#C4BCAD]">·</span> {l.leadNumber}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11px] text-[#8A8072]">{CHANNEL_LABEL[l.channel as LeadChannel]}</span>
                      </div>
                      <p className="admin-numeric mt-1.5 text-[12px] text-[#4A4235]">
                        {l.checkIn && l.checkOut
                          ? `${DATE_SHORT.format(new Date(l.checkIn))} – ${DATE_SHORT.format(new Date(l.checkOut))}`
                          : "Flexible"}
                        {nights > 0 && <span className="text-[#8A8072]"> · {nights}n</span>}
                        {account && <span className="text-[#8A8072]"> · {account.name}</span>}
                      </p>
                      <p className="truncate text-[11px] text-[#8A8072]">
                        {[l.preferredLocation, l.propertyType, l.bedrooms ? `${l.bedrooms}BHK` : null, l.privatePoolRequired ? "Pool" : null]
                          .filter(Boolean)
                          .join(" · ") || "No requirements noted"}
                      </p>
                    </Link>
                    <div className="flex items-center justify-between gap-2 px-4 pb-3">
                      <div className="flex items-center gap-2">
                        <LeadAssignControl leadId={l.id} staff={activeStaffOptions} initialStaffId={l.assignedStaffId} />
                        <LeadStatusControl id={l.id} initialStatus={l.status as LeadStatus} />
                      </div>
                      <div className="shrink-0 text-right text-[11px]">
                        <NextFollowUp dueAt={nextFollowUpByLead.get(l.id)} today={today} />
                        <span className="block text-[#8A8072]">{relativeTime(new Date(l.lastActivityAt))}</span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Desktop/tablet: the original dense table. */}
            <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[920px] text-sm">
              <thead>
                <tr className="whitespace-nowrap border-b border-[hsl(38_18%_92%)] text-left text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#857B6C]">
                  <th className="px-4 py-3">Guest</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Stay</th>
                  <th className="px-4 py-3">Requirements</th>
                  <th className="px-4 py-3">Assigned</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Follow-up</th>
                  <th className="px-4 py-3">Last activity</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((l) => {
                  const account = l.communicationAccountId ? accountById.get(l.communicationAccountId) : undefined;
                  const nights =
                    l.checkIn && l.checkOut
                      ? Math.max(0, Math.round((new Date(l.checkOut).getTime() - new Date(l.checkIn).getTime()) / 86400000))
                      : 0;
                  return (
                    <tr key={l.id} className="border-b border-[hsl(38_18%_94%)] last:border-0 hover:bg-[hsl(38_30%_97%)]">
                      <td className="px-4 py-3">
                        <Link href={`/admin/queries/${l.id}`} className="block">
                          <p className="truncate font-medium text-[#2A2A2A] hover:underline">{l.guestName}</p>
                          <p className="admin-numeric truncate text-[11px] text-[#8A8072]">
                            {l.phone} <span className="text-[#C4BCAD]">·</span> {l.leadNumber}
                          </p>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-[12px] text-[#4A4235]">
                        {CHANNEL_LABEL[l.channel as LeadChannel]}
                        {account && <p className="text-[11px] text-[#8A8072]">{account.name}</p>}
                      </td>
                      <td className="px-4 py-3">
                        <p className="admin-numeric whitespace-nowrap text-[13px] text-[#4A4235]">
                          {l.checkIn && l.checkOut
                            ? `${DATE_SHORT.format(new Date(l.checkIn))} – ${DATE_SHORT.format(new Date(l.checkOut))}`
                            : "Flexible"}
                          {nights > 0 && <span className="text-[#8A8072]"> · {nights}n</span>}
                        </p>
                        <p className="text-[11px] text-[#8A8072]">
                          {[l.adultsCount ? `${l.adultsCount} adults` : null, l.childrenCount ? `${l.childrenCount} children` : null]
                            .filter(Boolean)
                            .join(", ") || "—"}
                        </p>
                      </td>
                      <td className="max-w-[220px] px-4 py-3 text-[12px] text-[#4A4235]">
                        <p className="truncate">{l.preferredLocation || "—"}</p>
                        <p className="truncate text-[11px] text-[#8A8072]">
                          {[l.propertyType, l.bedrooms ? `${l.bedrooms}BHK` : null, l.privatePoolRequired ? "Pool" : null, l.petFriendly ? "Pet-friendly" : null]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <LeadAssignControl leadId={l.id} staff={activeStaffOptions} initialStaffId={l.assignedStaffId} />
                      </td>
                      <td className="px-4 py-3">
                        <LeadStatusControl id={l.id} initialStatus={l.status as LeadStatus} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[11px]">
                        <NextFollowUp dueAt={nextFollowUpByLead.get(l.id)} today={today} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[11px] text-[#8A8072]">
                        {relativeTime(new Date(l.lastActivityAt))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function FilterTab({
  label,
  count,
  href,
  active,
  dot,
}: {
  label: string;
  count: number;
  href: string;
  active: boolean;
  dot?: string;
}) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs transition-colors ${
        active ? "bg-[#2A2A2A] text-white" : "border border-[hsl(38_18%_88%)] bg-white text-[#4A4235] hover:bg-[hsl(38_30%_93%)]"
      }`}
    >
      {dot && <span className={`inline-block h-2 w-2 rounded-full ${dot}`} />}
      {label}
      <span className={`admin-numeric text-[11px] font-semibold ${active ? "text-white/70" : "text-[#A79E8E]"}`}>{count}</span>
    </Link>
  );
}

function SourceLink({ label, href, active }: { label: string; href: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={`rounded-full px-2.5 py-1 text-[11px] transition-colors ${
        active ? "bg-[hsl(38_30%_90%)] font-medium text-[#3A342A]" : "text-[#8A8072] hover:bg-[hsl(38_30%_95%)]"
      }`}
    >
      {label}
    </Link>
  );
}
