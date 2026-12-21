import Link from "next/link";
import {
  CalendarX, Download, CalendarCheck2, CalendarClock, CalendarArrowDown, BedDouble, ChevronRight,
} from "lucide-react";
import { BookingSearch } from "./booking-search";
import type { OperationalView } from "@/lib/booking/dashboard";

export type BookingStatus =
  | "TENTATIVE"
  | "CONFIRMED"
  | "CHECKED_IN"
  | "CHECKED_OUT"
  | "CANCELLED"
  | "NO_SHOW";

export type PaymentStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID";

export type BookingListRow = {
  id: string;
  bookingNumber: string;
  guestName: string;
  guestPhone: string | null;
  propertyName: string;
  propertyPlace: string | null;
  checkIn: string;
  checkOut: string;
  nights: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  finalAmountRupees: number;
  balanceDueRupees: number;
  source: string;
  createdAt: string;
  checkingOutToday: boolean;
  checkingOutTomorrow: boolean;
};

export type BookingsTableProps = {
  bookings: BookingListRow[];
  totalCount: number;
  statusCounts: Record<BookingStatus, number>;
  activeStatus?: BookingStatus;
  makeStatusHref: (status?: BookingStatus) => string;
  viewCounts: Record<OperationalView, number>;
  activeView?: OperationalView;
  makeViewHref: (view?: OperationalView) => string;
};

const STATUS_ORDER: BookingStatus[] = [
  "TENTATIVE", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "CANCELLED", "NO_SHOW",
];

const SUMMARY_CARDS: Array<{
  view: OperationalView;
  label: string;
  sub: string;
  icon: typeof CalendarCheck2;
}> = [
  { view: "checkin_today", label: "Check-in Today", sub: "Guests arriving today", icon: CalendarCheck2 },
  { view: "checkin_tomorrow", label: "Check-in Tomorrow", sub: "Guests arriving tomorrow", icon: CalendarClock },
  { view: "checkout_today", label: "Check-out Today", sub: "Guests departing today", icon: CalendarArrowDown },
  { view: "staying", label: "Currently Staying", sub: "Guests in-house", icon: BedDouble },
];

const VIEW_TAB_ORDER: OperationalView[] = [
  "checkin_today", "checkin_tomorrow", "checkout_today", "checkout_tomorrow", "staying", "upcoming_7d",
];

const VIEW_LABEL: Record<OperationalView, string> = {
  checkin_today: "Check-in Today",
  checkin_tomorrow: "Check-in Tomorrow",
  checkout_today: "Check-out Today",
  checkout_tomorrow: "Check-out Tomorrow",
  staying: "Currently Staying",
  upcoming_7d: "Upcoming 7 Days",
};

const STATUS_LABEL: Record<BookingStatus, string> = {
  TENTATIVE: "Tentative",
  CONFIRMED: "Confirmed",
  CHECKED_IN: "Checked-in",
  CHECKED_OUT: "Checked-out",
  CANCELLED: "Cancelled",
  NO_SHOW: "No-show",
};

const STATUS_PILL: Record<BookingStatus, string> = {
  CANCELLED: "bg-[#F6D8D4] text-[#B84A45]",
  NO_SHOW: "bg-[#F5E3CC] text-[#B36B1E]",
  CHECKED_OUT: "bg-[#EDE5F7] text-[#6B5091]",
  CHECKED_IN: "bg-[#F9DAC8] text-[#D9855A]",
  CONFIRMED: "bg-[#D8E9DD] text-[#3E6B4C]",
  TENTATIVE: "bg-[#E5D5CD] text-[#8A6B5F]",
};

const STATUS_DOT: Record<BookingStatus, string> = {
  CANCELLED: "bg-[#B84A45]",
  NO_SHOW: "bg-[#B36B1E]",
  CHECKED_OUT: "bg-[#6B5091]",
  CHECKED_IN: "bg-[#D9855A]",
  CONFIRMED: "bg-[#3E6B4C]",
  TENTATIVE: "bg-[#8A6B5F]",
};

const AVATAR_PALETTE = [
  "bg-[#E4EAD9] text-[#5D7050]",
  "bg-[#F5E3D1] text-[#B87850]",
  "bg-[#EDE5F7] text-[#6B5091]",
  "bg-[#F9DAC8] text-[#D9855A]",
  "bg-[#D8E9DD] text-[#3E6B4C]",
  "bg-[#F6D8D4] text-[#B84A45]",
];

const DATE_SHORT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short" });
const INR = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0,
});

function initials(name: string): string {
  return name.trim().split(/\s+/).map((part) => part[0]?.toUpperCase() ?? "").slice(0, 2).join("") || "?";
}

function avatarBg(seed: string): string {
  let n = 0;
  for (let i = 0; i < seed.length; i++) n = (n + seed.charCodeAt(i)) % AVATAR_PALETTE.length;
  return AVATAR_PALETTE[n];
}

function formatDate(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : DATE_SHORT.format(date);
}

function statusPill(status: BookingStatus) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${STATUS_PILL[status]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} />
      {STATUS_LABEL[status]}
    </span>
  );
}

function FilterTab({
  label, count, href, active, dot,
}: {
  label: string; count: number; href: string; active: boolean; dot?: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs transition-colors ${
        active
          ? "bg-[#2A2A2A] text-white"
          : "border border-[hsl(38_18%_88%)] bg-white text-[#4A4235] hover:bg-[hsl(38_30%_93%)]"
      }`}
    >
      {dot && <span className={`inline-block h-2 w-2 rounded-full ${dot}`} />}
      {label}
      <span className={`admin-numeric text-[11px] font-semibold ${active ? "text-white/70" : "text-[#A79E8E]"}`}>
        {count}
      </span>
    </Link>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <CalendarX className="h-8 w-8 text-[#8A8072]" strokeWidth={1.5} />
      <p className="text-sm text-[#8A8072]">{message}</p>
    </div>
  );
}

function SummaryCard({
  label, sub, count, href, active, icon: Icon,
}: {
  label: string; sub: string; count: number; href: string; active: boolean; icon: typeof CalendarCheck2;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`group flex items-center gap-3 rounded-2xl border p-4 transition-colors ${
        active
          ? "border-[#5D7050] bg-[hsl(96_24%_95%)]"
          : "border-[hsl(38_18%_88%)] bg-white hover:bg-[hsl(38_30%_97%)]"
      }`}
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[hsl(96_24%_92%)] text-[#5D7050]">
        <Icon className="h-5 w-5" strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1 [overflow-wrap:normal]">
        <span className="admin-numeric block text-2xl font-semibold leading-tight text-[#23211C]">{count}</span>
        <span className="mt-0.5 block text-xs font-medium text-[#4A4235]">{label}</span>
        <span className="mt-0.5 block text-[11px] text-[#8A8072]">{sub}</span>
      </span>
      <ChevronRight className="hidden h-4 w-4 shrink-0 text-[#C4BCAD] transition-transform group-hover:translate-x-0.5 sm:block" />
    </Link>
  );
}

export function BookingsTable({
  bookings, totalCount, statusCounts, activeStatus, makeStatusHref,
  viewCounts, activeView, makeViewHref,
}: BookingsTableProps) {
  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="admin-page-title">All Bookings</h1>
          <p className="admin-subtitle mt-3">
            <span className="admin-numeric font-semibold text-[#23211C]">{totalCount}</span>{" "}total
          </p>
        </div>
        <div className="flex flex-1 items-center gap-2 sm:max-w-md sm:justify-end">
          <BookingSearch />
          <Link
            href="/api/admin/bookings/export"
            className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[hsl(38_18%_88%)] bg-white px-3 py-2 text-xs font-medium text-[#4A4235] hover:bg-[hsl(38_30%_93%)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </Link>
        </div>
      </header>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {SUMMARY_CARDS.map((card) => (
          <SummaryCard
            key={card.view}
            label={card.label}
            sub={card.sub}
            count={viewCounts[card.view]}
            href={makeViewHref(activeView === card.view ? undefined : card.view)}
            active={activeView === card.view}
            icon={card.icon}
          />
        ))}
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-2">
        <FilterTab label="All" count={totalCount} href={makeStatusHref(undefined)} active={!activeStatus} />
        {STATUS_ORDER.filter((status) => statusCounts[status] > 0 || activeStatus === status).map((status) => (
          <FilterTab
            key={status}
            label={STATUS_LABEL[status]}
            count={statusCounts[status]}
            dot={STATUS_DOT[status]}
            href={makeStatusHref(status)}
            active={activeStatus === status}
          />
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[hsl(38_18%_92%)] pt-3">
        <FilterTab label="All Bookings" count={totalCount} href={makeViewHref(undefined)} active={!activeView} />
        {VIEW_TAB_ORDER.map((view) => (
          <FilterTab
            key={view}
            label={VIEW_LABEL[view]}
            count={viewCounts[view]}
            href={makeViewHref(view)}
            active={activeView === view}
          />
        ))}
      </div>

      {/* The grid wrapper (not just min-w-0 on the section) is load-bearing:
          it's what makes the section a grid ITEM, which is required for its
          min-w-0 + overflow-hidden to collapse its min-content contribution
          to the shared admin flex layout — without it, the 900px-wide table
          forces the whole page wider than the viewport on mobile. Same
          pattern the Inquiries page uses for the same reason. */}
      <div className="mt-5 grid">
      <section className="min-w-0 overflow-hidden rounded-2xl border border-[hsl(38_18%_88%)] bg-white">
        {bookings.length === 0 ? (
          <EmptyState message="No bookings found." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[hsl(38_18%_88%)] bg-[hsl(38_30%_97%)]">
                    {["Guest", "Property", "Stay", "Status"].map((label) => (
                      <th key={label} className="px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A8072]">{label}</th>
                    ))}
                    <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A8072]">Final Amount</th>
                    <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A8072]">Balance Due</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((booking) => {
                    const searchText = [
                      booking.guestName, booking.guestPhone ?? "", booking.propertyName,
                      booking.propertyPlace ?? "", booking.bookingNumber, booking.source,
                    ].join(" ").toLowerCase();
                    const href = `/admin/bookings/${booking.id}`;
                    const settled = booking.balanceDueRupees <= 0;

                    return (
                      <tr
                        key={booking.id}
                        data-search={searchText}
                        className="border-b border-[hsl(38_18%_94%)] transition-colors last:border-b-0 hover:bg-[hsl(38_30%_97%)]"
                      >
                        <td className="px-4 py-3.5">
                          <Link href={href} className="flex min-w-0 items-center gap-3">
                            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${avatarBg(booking.guestName)}`}>
                              {initials(booking.guestName)}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-semibold text-[#2A2A2A]">{booking.guestName}</span>
                              <span className="mt-0.5 block text-[11px] text-[#8A8072]">{booking.guestPhone || "No phone number"}</span>
                              <span className="mt-0.5 block text-[10px] text-[#A79E8E]">{booking.bookingNumber}</span>
                            </span>
                          </Link>
                        </td>
                        <td className="px-4 py-3.5">
                          <Link href={href} className="block">
                            <span className="block text-xs font-medium text-[#2A2A2A]">{booking.propertyName}</span>
                            <span className="mt-0.5 block text-[11px] text-[#8A8072]">{booking.propertyPlace || "—"}</span>
                          </Link>
                        </td>
                        <td className="px-4 py-3.5">
                          <Link href={href} className="block">
                            <span className="block whitespace-nowrap text-xs text-[#2A2A2A]">{formatDate(booking.checkIn)} – {formatDate(booking.checkOut)}</span>
                            <span className="mt-0.5 block text-[11px] text-[#8A8072]">{booking.nights}n</span>
                            {booking.status !== "CHECKED_OUT" && (booking.checkingOutToday || booking.checkingOutTomorrow) && (
                              <span
                                className={`mt-1 inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                  booking.checkingOutToday ? "bg-[#F5E3CC] text-[#B36B1E]" : "bg-[hsl(38_30%_93%)] text-[#8A8072]"
                                }`}
                              >
                                Checking out {booking.checkingOutToday ? "today" : "tomorrow"}
                              </span>
                            )}
                          </Link>
                        </td>
                        <td className="px-4 py-3.5"><Link href={href} className="inline-block">{statusPill(booking.status)}</Link></td>
                        <td className="px-4 py-3.5 text-right">
                          <Link href={href} className="admin-numeric block whitespace-nowrap text-xs font-semibold text-[#2A2A2A]">{INR.format(booking.finalAmountRupees)}</Link>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Link href={href} className={`admin-numeric block whitespace-nowrap text-xs font-semibold ${settled ? "text-[#3E6B4C]" : "text-[#B36B1E]"}`}>
                            {INR.format(booking.balanceDueRupees)}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div id="booking-search-empty" hidden><EmptyState message="No bookings match your search." /></div>
            <div id="booking-pager" />
          </>
        )}
      </section>
      </div>
    </div>
  );
}
