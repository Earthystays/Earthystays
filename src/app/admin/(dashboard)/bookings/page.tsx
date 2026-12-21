import { desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { nightsBetween } from "@/lib/booking/overlap";
import {
  classifyOperational, isOperationalView, matchesOperationalView, todayIST,
  type OperationalView,
} from "@/lib/booking/dashboard";
import { BookingsTable, type BookingListRow, type BookingStatus, type PaymentStatus } from "./bookings-table";

export const dynamic = "force-dynamic";
export const metadata = { title: "All Bookings · Admin · Earthy Stays" };

/** The 6 manually-set statuses the admin Bookings UI exposes. COMPLETED/EXPIRED
 *  are system-only states from the dormant gateway flow — bookings in one of
 *  those states still show under "All" but never get their own filter tab. */
const MANUAL_STATUSES: BookingStatus[] = [
  "TENTATIVE", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "CANCELLED", "NO_SHOW",
];

const SOURCE_LABEL: Record<string, string> = {
  direct: "Direct",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  phone_call: "Phone Call",
  referral: "Referral",
  repeat_guest: "Repeat Guest",
  airbnb: "Airbnb",
  booking_com: "Booking.com",
  other: "Other",
};

function isManualStatus(status: string): status is BookingStatus {
  return (MANUAL_STATUSES as string[]).includes(status);
}

function toRowPaymentStatus(status: string): PaymentStatus {
  return status === "PAID" || status === "PARTIALLY_PAID" ? status : "UNPAID";
}

type SearchParams = Promise<{ status?: string; when?: string }>;

export default async function BookingsListPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const activeStatus = sp.status && isManualStatus(sp.status) ? sp.status : undefined;
  const activeView = sp.when && isOperationalView(sp.when) ? sp.when : undefined;

  const db = getDb();

  // Admin-created bookings are always kind="property" — the dormant gateway
  // flow's experience bookings (if any ever exist) are out of scope here.
  const allBookings = await db.query.bookings.findMany({
    where: eq(schema.bookings.kind, "property"),
    orderBy: [desc(schema.bookings.createdAt)],
  });

  const statusCounts = Object.fromEntries(MANUAL_STATUSES.map((s) => [s, 0])) as Record<BookingStatus, number>;
  for (const b of allBookings) {
    if (isManualStatus(b.bookingStatus)) statusCounts[b.bookingStatus]++;
  }

  const today = todayIST();
  const operationalFlags = new Map(
    allBookings.map((b) => [b.id, classifyOperational(b.checkIn ?? "", b.checkOut ?? "", b.bookingStatus, today)]),
  );
  const viewCounts: Record<OperationalView, number> = {
    checkin_today: 0, checkin_tomorrow: 0, checkout_today: 0, checkout_tomorrow: 0, staying: 0, upcoming_7d: 0,
  };
  for (const flags of operationalFlags.values()) {
    if (flags.checkInToday) viewCounts.checkin_today++;
    if (flags.checkInTomorrow) viewCounts.checkin_tomorrow++;
    if (flags.checkOutToday) viewCounts.checkout_today++;
    if (flags.checkOutTomorrow) viewCounts.checkout_tomorrow++;
    if (flags.currentlyStaying) viewCounts.staying++;
    if (flags.upcoming7Days) viewCounts.upcoming_7d++;
  }

  const filtered = allBookings.filter((b) => {
    if (activeStatus && b.bookingStatus !== activeStatus) return false;
    if (activeView && !matchesOperationalView(operationalFlags.get(b.id)!, activeView)) return false;
    return true;
  });

  const guestIds = [...new Set(filtered.map((b) => b.guestId))];
  const propertySlugs = [...new Set(filtered.map((b) => b.propertyId).filter((x): x is string => !!x))];
  const bookingIds = filtered.map((b) => b.id);

  const [guests, properties, payments] = await Promise.all([
    guestIds.length ? db.query.users.findMany({ where: inArray(schema.users.id, guestIds) }) : Promise.resolve([]),
    propertySlugs.length
      ? db.query.properties.findMany({ where: inArray(schema.properties.slug, propertySlugs) })
      : Promise.resolve([]),
    bookingIds.length
      ? db.query.bookingPayments.findMany({ where: inArray(schema.bookingPayments.bookingId, bookingIds) })
      : Promise.resolve([]),
  ]);

  const guestById = new Map(guests.map((g) => [g.id, g]));
  const propertyBySlug = new Map(properties.map((p) => [p.slug, p]));
  const paidPaiseByBooking = new Map<string, number>();
  for (const p of payments) {
    paidPaiseByBooking.set(p.bookingId, (paidPaiseByBooking.get(p.bookingId) ?? 0) + p.amountPaise);
  }

  const rows: BookingListRow[] = filtered.map((b) => {
    const guest = guestById.get(b.guestId);
    const property = b.propertyId ? propertyBySlug.get(b.propertyId) : undefined;
    const finalPaise = b.finalBookingAmountPaise ?? b.guestTotalPaise;
    const paidPaise = paidPaiseByBooking.get(b.id) ?? 0;
    const flags = operationalFlags.get(b.id);

    return {
      id: b.id,
      bookingNumber: b.bookingNumber,
      guestName: guest?.fullName ?? "Unknown guest",
      guestPhone: guest?.phone ?? null,
      propertyName: property?.name ?? b.propertyId ?? "—",
      propertyPlace: property ? [property.city, property.state].filter(Boolean).join(", ") || null : null,
      checkIn: b.checkIn ?? "",
      checkOut: b.checkOut ?? "",
      nights: b.checkIn && b.checkOut ? nightsBetween(b.checkIn, b.checkOut) : 0,
      status: isManualStatus(b.bookingStatus) ? b.bookingStatus : "TENTATIVE",
      paymentStatus: toRowPaymentStatus(b.paymentStatus),
      finalAmountRupees: finalPaise / 100,
      balanceDueRupees: (finalPaise - paidPaise) / 100,
      source: b.bookingSource ? (SOURCE_LABEL[b.bookingSource] ?? b.bookingSource) : "—",
      createdAt: b.createdAt.toISOString(),
      checkingOutToday: flags?.checkOutToday ?? false,
      checkingOutTomorrow: flags?.checkOutTomorrow ?? false,
    };
  });

  const buildHref = (status?: BookingStatus, when?: OperationalView) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (when) params.set("when", when);
    const qs = params.toString();
    return qs ? `/admin/bookings?${qs}` : "/admin/bookings";
  };
  const makeStatusHref = (status?: BookingStatus) => buildHref(status, activeView);
  const makeViewHref = (when?: OperationalView) => buildHref(activeStatus, when);

  return (
    <BookingsTable
      bookings={rows}
      totalCount={allBookings.length}
      statusCounts={statusCounts}
      activeStatus={activeStatus}
      makeStatusHref={makeStatusHref}
      viewCounts={viewCounts}
      activeView={activeView}
      makeViewHref={makeViewHref}
    />
  );
}
