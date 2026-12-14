import { NextResponse } from "next/server";
import { desc, inArray } from "drizzle-orm";
import { requireAdminApi } from "@/lib/admin-auth";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { nightsBetween } from "@/lib/booking/overlap";
import type { TaxSnapshot } from "@/lib/finance/tax";

/**
 * Full admin check — signature, expiry AND revocation. Identical to what every
 * other admin surface enforces, so this route is not a weaker side door.
 */
async function isAuthed(): Promise<boolean> {
  return (await requireAdminApi()) !== null;
}

const STATUS_LABEL: Record<string, string> = {
  TENTATIVE: "Tentative",
  CONFIRMED: "Confirmed",
  CHECKED_IN: "Checked-in",
  CHECKED_OUT: "Checked-out",
  CANCELLED: "Cancelled",
  NO_SHOW: "No-show",
  PENDING_PAYMENT: "Pending Payment",
  COMPLETED: "Completed",
  EXPIRED: "Expired",
};

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  UNPAID: "Unpaid",
  PARTIALLY_PAID: "Partially Paid",
  PAID: "Paid",
  PROCESSING: "Processing",
  FAILED: "Failed",
  REFUND_PENDING: "Refund Pending",
  PARTIALLY_REFUNDED: "Partially Refunded",
  REFUNDED: "Refunded",
};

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

export async function GET() {
  if (!(await isAuthed())) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const db = getDb();
  const bookings = await db.query.bookings.findMany({
    where: (b, { eq }) => eq(b.kind, "property"),
    orderBy: [desc(schema.bookings.createdAt)],
  });

  const guestIds = [...new Set(bookings.map((b) => b.guestId))];
  const propertySlugs = [...new Set(bookings.map((b) => b.propertyId).filter((x): x is string => !!x))];
  const bookingIds = bookings.map((b) => b.id);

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

  const header = [
    "Booking Number",
    "Guest",
    "Phone",
    "Email",
    "Property",
    "Location",
    "Check-in",
    "Check-out",
    "Nights",
    "Adults",
    "Children",
    "Status",
    "Payment Status",
    "Source",
    "Price Per Night (INR)",
    "Accommodation Amount (INR)",
    "Discount (INR)",
    "Additional Charges (INR)",
    "Taxable Amount (INR)",
    "GST Rate (%)",
    "GST Amount (INR)",
    "Security Deposit (INR)",
    "Final Amount (INR)",
    "Amount Paid (INR)",
    "Balance Due (INR)",
    "Internal Notes",
    "Created",
  ];

  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const toRupees = (paise: number) => (paise / 100).toFixed(2);

  const rows = bookings.map((b) => {
    const guest = guestById.get(b.guestId);
    const property = b.propertyId ? propertyBySlug.get(b.propertyId) : undefined;
    const place = property ? [property.city, property.state].filter(Boolean).join(", ") : "";
    const finalAmountPaise = b.finalBookingAmountPaise ?? b.guestTotalPaise;
    const paidPaise = paidPaiseByBooking.get(b.id) ?? 0;
    const nights = b.checkIn && b.checkOut ? nightsBetween(b.checkIn, b.checkOut) : 0;
    const gstRateBps = b.gstRateBps ?? 0;
    const taxSnapshot = gstRateBps > 0 ? (b.taxSnapshot as TaxSnapshot) : null;

    return [
      b.bookingNumber,
      guest?.fullName ?? "",
      guest?.phone ?? "",
      guest?.email ?? "",
      property?.name ?? b.propertyId ?? "",
      place,
      b.checkIn ?? "",
      b.checkOut ?? "",
      String(nights),
      String(b.adultsCount ?? b.guestsCount),
      String(b.childrenCount ?? 0),
      STATUS_LABEL[b.bookingStatus] ?? b.bookingStatus,
      PAYMENT_STATUS_LABEL[b.paymentStatus] ?? b.paymentStatus,
      b.bookingSource ? (SOURCE_LABEL[b.bookingSource] ?? b.bookingSource) : "",
      b.pricePerNightPaise != null ? toRupees(b.pricePerNightPaise) : "",
      toRupees(b.guestPricePaise),
      toRupees(b.discountPaise),
      toRupees(b.additionalChargesPaise),
      taxSnapshot ? toRupees(taxSnapshot.taxableAmountPaise) : "",
      taxSnapshot ? (gstRateBps / 100).toFixed(2) : "",
      taxSnapshot ? toRupees(taxSnapshot.gstPaise) : "",
      toRupees(b.securityDepositPaise),
      toRupees(finalAmountPaise),
      toRupees(paidPaise),
      toRupees(finalAmountPaise - paidPaise),
      b.internalNotes ?? "",
      b.createdAt.toISOString(),
    ].map(escape).join(",");
  });

  const csv = [header.map(escape).join(","), ...rows].join("\n");
  const filename = `earthystays-bookings-${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
