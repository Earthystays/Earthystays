import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { nightsBetween } from "@/lib/booking/overlap";
import type { TaxSnapshot } from "@/lib/finance/tax";
import { getReviewRequestForBooking } from "@/lib/reviews/request-service";
import { BookingDetailView, type BookingDetail } from "./booking-detail-view";
import type { BookingPaymentEntry } from "./payment-ledger";
import type { BookingStatus } from "../bookings-table";

export const dynamic = "force-dynamic";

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

const MANUAL_STATUSES: readonly string[] = [
  "TENTATIVE", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "CANCELLED", "NO_SHOW",
];

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `Booking ${id.slice(0, 8)} · Admin · Earthy Stays` };
}

export default async function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();

  const booking = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, id) });
  if (!booking || booking.kind !== "property") notFound();

  const [guest, property, paymentRows, reviewRequest] = await Promise.all([
    db.query.users.findFirst({ where: eq(schema.users.id, booking.guestId) }),
    booking.propertyId
      ? db.query.properties.findFirst({ where: eq(schema.properties.slug, booking.propertyId) })
      : Promise.resolve(undefined),
    db.query.bookingPayments.findMany({ where: eq(schema.bookingPayments.bookingId, booking.id) }),
    getReviewRequestForBooking(booking.id),
  ]);

  const finalAmountPaise = booking.finalBookingAmountPaise ?? booking.guestTotalPaise;
  const paidSoFarPaise = paymentRows.reduce((sum, p) => sum + p.amountPaise, 0);
  // GST is 0 for every booking created before this existed, and for any
  // admin booking where GST wasn't enabled — the detail/invoice/export views
  // only show a GST line when gstRateBps > 0, so old rows render unchanged.
  const gstRateBps = booking.gstRateBps ?? 0;
  const taxSnapshot = gstRateBps > 0 ? (booking.taxSnapshot as TaxSnapshot) : null;

  const payments: BookingPaymentEntry[] = paymentRows.map((p) => ({
    id: p.id,
    amountRupees: p.amountPaise / 100,
    paidAt: p.paidAt.toISOString(),
    method: p.method,
    referenceId: p.referenceId,
    notes: p.notes,
  }));

  const adultsCount = booking.adultsCount ?? booking.guestsCount;
  const childrenCount = booking.childrenCount ?? 0;

  const detail: BookingDetail = {
    id: booking.id,
    bookingNumber: booking.bookingNumber,
    status: (MANUAL_STATUSES.includes(booking.bookingStatus) ? booking.bookingStatus : "TENTATIVE") as BookingStatus,

    guestName: guest?.fullName ?? "Unknown guest",
    guestPhone: guest?.phone ?? null,
    guestWhatsapp: guest?.whatsapp ?? null,
    guestEmail: guest?.email ?? null,
    guestAddress: guest?.address ?? null,
    guestCity: guest?.city ?? null,
    guestState: guest?.state ?? null,
    guestCountry: guest?.country ?? null,

    propertyName: property?.name ?? booking.propertyId ?? "—",
    propertyPlace: property ? [property.city, property.state].filter(Boolean).join(", ") || null : null,
    checkIn: booking.checkIn ?? "",
    checkOut: booking.checkOut ?? "",
    nights: booking.checkIn && booking.checkOut ? nightsBetween(booking.checkIn, booking.checkOut) : 0,
    adultsCount,
    childrenCount,
    source: booking.bookingSource ? (SOURCE_LABEL[booking.bookingSource] ?? booking.bookingSource) : "—",

    pricePerNightRupees: booking.pricePerNightPaise != null ? booking.pricePerNightPaise / 100 : null,
    accommodationAmountRupees: booking.guestPricePaise / 100,
    discountRupees: booking.discountPaise / 100,
    additionalChargesRupees: booking.additionalChargesPaise / 100,
    securityDepositRupees: booking.securityDepositPaise / 100,
    gstRateBps,
    taxableAmountRupees: taxSnapshot ? taxSnapshot.taxableAmountPaise / 100 : null,
    gstAmountRupees: taxSnapshot ? taxSnapshot.gstPaise / 100 : null,
    finalAmountRupees: finalAmountPaise / 100,
    balanceDueRupees: (finalAmountPaise - paidSoFarPaise) / 100,

    payments,
    internalNotes: booking.internalNotes,
    createdAt: booking.createdAt.toISOString(),

    invoiceNumber: booking.invoiceNumber,
    invoicePdfUrl: booking.invoicePdfUrl,

    guestId: booking.guestId,
    guestWhatsappOptIn: guest?.whatsappOptIn ?? false,
    hasCheckedOut: booking.checkedOutAt != null,
    reviewRequest: reviewRequest
      ? {
          status: reviewRequest.status,
          emailSentAt: reviewRequest.emailSentAt?.toISOString() ?? null,
          emailAttemptCount: reviewRequest.emailAttemptCount,
          emailLastError: reviewRequest.emailLastError,
          whatsappSentAt: reviewRequest.whatsappSentAt?.toISOString() ?? null,
          whatsappAttemptCount: reviewRequest.whatsappAttemptCount,
          whatsappLastError: reviewRequest.whatsappLastError,
          reminderEmailSentAt: reviewRequest.reminderEmailSentAt?.toISOString() ?? null,
          reminderWhatsappSentAt: reviewRequest.reminderWhatsappSentAt?.toISOString() ?? null,
          finalEmailSentAt: reviewRequest.finalEmailSentAt?.toISOString() ?? null,
          reviewId: reviewRequest.reviewId,
          expiresAt: reviewRequest.expiresAt.toISOString(),
          revokedAt: reviewRequest.revokedAt?.toISOString() ?? null,
        }
      : null,
  };

  return <BookingDetailView booking={detail} />;
}
