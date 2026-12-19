"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, Mail, MapPin, Phone, MessageCircle, Receipt, Download } from "lucide-react";
import { toast } from "sonner";
import { updateInternalNotesAction } from "../actions";
import { BookingStatusControl } from "./booking-status-control";
import { CancelBookingButton } from "./cancel-booking-button";
import { PaymentLedger, type BookingPaymentEntry } from "./payment-ledger";
import { SendConfirmationButton } from "./send-confirmation-button";
import { ReviewRequestCard, type ReviewRequestDetail } from "./review-request-card";

export type BookingDetail = {
  id: string;
  bookingNumber: string;
  status: "TENTATIVE" | "CONFIRMED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED" | "NO_SHOW";

  guestName: string;
  guestPhone: string | null;
  guestWhatsapp: string | null;
  guestEmail: string | null;
  guestAddress: string | null;
  guestCity: string | null;
  guestState: string | null;
  guestCountry: string | null;

  propertyName: string;
  propertyPlace: string | null;
  checkIn: string;
  checkOut: string;
  nights: number;
  adultsCount: number;
  childrenCount: number;
  source: string;

  /** Nullable — bookings created before per-night pricing existed never
   *  stored a nightly rate, only the lump-sum total below. */
  pricePerNightRupees: number | null;
  accommodationAmountRupees: number;
  discountRupees: number;
  additionalChargesRupees: number;
  securityDepositRupees: number;
  /** 0 for every booking without GST (the common case) — GST line items are
   *  only shown when this is > 0. */
  gstRateBps: number;
  taxableAmountRupees: number | null;
  gstAmountRupees: number | null;
  finalAmountRupees: number;
  balanceDueRupees: number;

  payments: BookingPaymentEntry[];
  internalNotes: string | null;
  createdAt: string;

  /** Null until the booking is confirmed and an invoice has been generated
   *  (on confirmation, or on first "Email confirmation" send). */
  invoiceNumber: string | null;
  invoicePdfUrl: string | null;

  /** Guest Review Automation (Phase 1). */
  guestId: string;
  guestWhatsappOptIn: boolean;
  hasCheckedOut: boolean;
  reviewRequest: ReviewRequestDetail | null;
};

export type BookingDetailViewProps = { booking: BookingDetail };

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const DATE_SHORT = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function formatDate(value: string): string {
  const date = new Date(value.length <= 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : DATE_SHORT.format(date);
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .slice(0, 2)
    .join("") || "?";
}

const AVATAR_PALETTE = [
  "bg-[#E4EAD9] text-[#5D7050]",
  "bg-[#F5E3D1] text-[#B87850]",
  "bg-[#EDE5F7] text-[#6B5091]",
  "bg-[#F9DAC8] text-[#D9855A]",
  "bg-[#D8E9DD] text-[#3E6B4C]",
  "bg-[#F6D8D4] text-[#B84A45]",
];

function avatarBg(seed: string): string {
  let n = 0;
  for (let i = 0; i < seed.length; i++) {
    n = (n + seed.charCodeAt(i)) % AVATAR_PALETTE.length;
  }
  return AVATAR_PALETTE[n];
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 text-xs">
      <dt className="shrink-0 text-[#8A8072]">{label}</dt>
      <dd className="min-w-0 flex-1 text-right text-[#2A2A2A]">{value}</dd>
    </div>
  );
}

function ActionBtn({
  href,
  bg,
  tone,
  label,
  icon,
}: {
  href?: string;
  bg: string;
  tone: string;
  label: string;
  icon: React.ReactNode;
}) {
  const className = `flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-3 text-[10px] font-medium transition-opacity ${
    href ? "hover:opacity-80" : "cursor-not-allowed opacity-45"
  } ${bg} ${tone}`;

  if (!href) {
    return (
      <div className={className} title={`${label} unavailable`}>
        {icon}
        {label}
      </div>
    );
  }

  return (
    <a href={href} className={className} aria-label={label}>
      {icon}
      {label}
    </a>
  );
}

function GuestCard({ booking }: { booking: BookingDetail }) {
  const phone = booking.guestPhone?.trim();
  const whatsapp = booking.guestWhatsapp?.trim() || phone;
  const email = booking.guestEmail?.trim();
  const waHref = whatsapp
    ? `https://wa.me/${whatsapp.replace(/[^\d]/g, "")}`
    : undefined;
  const telHref = phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : undefined;
  const address = booking.guestAddress?.trim();
  const cityStateCountry = [
    booking.guestCity,
    booking.guestState,
    booking.guestCountry,
  ].filter(Boolean).join(", ");

  return (
    <section className="overflow-hidden rounded-2xl border border-[hsl(38_18%_88%)] bg-white">
      <div className="border-b border-[hsl(38_18%_92%)] px-5 py-4">
        <h2 className="admin-card-title">Guest information</h2>
        <div className="mt-4 flex min-w-0 items-center gap-3">
          <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-sm font-semibold ${avatarBg(booking.guestName)}`}>
            {initials(booking.guestName)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold text-[#2A2A2A]">{booking.guestName}</p>
            <p className="mt-0.5 text-xs text-[#8A8072]">{phone || "No phone number"}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 border-b border-[hsl(38_18%_92%)] px-5 py-4">
        <ActionBtn
          href={waHref}
          bg="bg-[#D8E9DD]"
          tone="text-[#3E6B4C]"
          label="WhatsApp"
          icon={<MessageCircle className="h-4 w-4" />}
        />
        <ActionBtn
          href={telHref}
          bg="bg-[#F9DAC8]"
          tone="text-[#D9855A]"
          label="Call"
          icon={<Phone className="h-4 w-4" />}
        />
        <ActionBtn
          href={email ? `mailto:${email}` : undefined}
          bg="bg-[#EDE5F7]"
          tone="text-[#6B5091]"
          label="Email"
          icon={<Mail className="h-4 w-4" />}
        />
      </div>

      <dl className="space-y-3 px-5 py-4">
        <DetailRow
          label="WhatsApp"
          value={whatsapp || "—"}
        />
        <DetailRow
          label="Email"
          value={email || "—"}
        />
        <DetailRow
          label="Address"
          value={
            address ? (
              <span className="inline-flex items-start justify-end gap-1">
                <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-[#8A8072]" />
                <span>{address}</span>
              </span>
            ) : "—"
          }
        />
        <DetailRow label="City / State / Country" value={cityStateCountry || "—"} />
      </dl>
    </section>
  );
}

function StayCard({ booking }: { booking: BookingDetail }) {
  const guestParts = [
    `${booking.adultsCount} adult${booking.adultsCount === 1 ? "" : "s"}`,
    booking.childrenCount > 0
      ? `${booking.childrenCount} child${booking.childrenCount === 1 ? "" : "ren"}`
      : null,
  ].filter(Boolean);

  return (
    <section className="rounded-2xl border border-[hsl(38_18%_88%)] bg-white">
      <div className="border-b border-[hsl(38_18%_92%)] px-5 py-4">
        <h2 className="admin-card-title">Stay details</h2>
      </div>
      <dl className="space-y-3 px-5 py-4">
        <DetailRow label="Property" value={<span className="font-medium">{booking.propertyName}</span>} />
        <DetailRow label="Location" value={booking.propertyPlace || "—"} />
        <DetailRow label="Check-in" value={formatDate(booking.checkIn)} />
        <DetailRow label="Check-out" value={formatDate(booking.checkOut)} />
        <DetailRow label="Nights" value={`${booking.nights}`} />
        <DetailRow label="Guests" value={guestParts.join(", ")} />
        <DetailRow label="Source" value={booking.source || "—"} />
        <DetailRow label="Booked on" value={formatDate(booking.createdAt)} />
      </dl>
    </section>
  );
}

function PricingCard({ booking }: { booking: BookingDetail }) {
  const hasGst = booking.gstRateBps > 0 && booking.taxableAmountRupees != null && booking.gstAmountRupees != null;
  const gstPercent = (booking.gstRateBps / 100).toFixed(2).replace(/\.00$/, "");

  return (
    <section className="rounded-2xl border border-[hsl(38_18%_88%)] bg-white">
      <div className="border-b border-[hsl(38_18%_92%)] px-5 py-4">
        <h2 className="admin-card-title">Pricing summary</h2>
      </div>
      <dl className="space-y-3 px-5 py-4">
        {booking.pricePerNightRupees != null && (
          <DetailRow label="Price per night" value={INR.format(booking.pricePerNightRupees)} />
        )}
        <DetailRow label="Accommodation amount" value={INR.format(booking.accommodationAmountRupees)} />
        <DetailRow label="Discount" value={booking.discountRupees > 0 ? `−${INR.format(booking.discountRupees)}` : INR.format(0)} />
        <DetailRow label="Additional charges" value={INR.format(booking.additionalChargesRupees)} />
        {hasGst && (
          <>
            <DetailRow label="Taxable amount" value={INR.format(booking.taxableAmountRupees!)} />
            <DetailRow label={`GST (${gstPercent}%)`} value={INR.format(booking.gstAmountRupees!)} />
          </>
        )}
        <DetailRow label="Refundable security deposit" value={INR.format(booking.securityDepositRupees)} />
      </dl>
      <div className="mx-5 mb-5 rounded-xl bg-[hsl(38_30%_97%)] p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold text-[#4A4235]">Final booking amount</span>
          <span className="admin-numeric text-base font-semibold text-[#2A2A2A]">{INR.format(booking.finalAmountRupees)}</span>
        </div>
        <p className="mt-1 text-[10px] text-[#8A8072]">Security deposit is refundable and excluded from this amount{hasGst ? " and from GST" : ""}.</p>
      </div>
    </section>
  );
}

function InternalNotes({ bookingId, initialNotes }: { bookingId: string; initialNotes: string | null }) {
  const [notes, setNotes] = useState(initialNotes ?? "");
  const [savedNotes, setSavedNotes] = useState(initialNotes ?? "");
  const [pending, startTransition] = useTransition();

  function persistNotes() {
    if (notes === savedNotes || pending) return;
    const previous = savedNotes;
    startTransition(async () => {
      const result = await updateInternalNotesAction(bookingId, notes);
      if (!result.ok) {
        setNotes(previous);
        toast.error(result.error ?? "Could not save internal notes");
      } else {
        setSavedNotes(notes);
        toast.success("Internal notes saved");
      }
    });
  }

  return (
    <section className="rounded-2xl border border-[hsl(38_18%_88%)] bg-white">
      <div className="border-b border-[hsl(38_18%_92%)] px-5 py-4">
        <h2 className="admin-card-title">Internal notes</h2>
        <p className="mt-1 text-[11px] text-[#8A8072]">Internal notes — never shown to guest</p>
      </div>
      <div className="p-5">
        <textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          onBlur={persistNotes}
          rows={4}
          placeholder="Add an internal note about this booking…"
          className="w-full resize-y rounded-xl border border-[hsl(38_18%_88%)] bg-[hsl(38_30%_98%)] px-3 py-3 text-xs text-[#2A2A2A] placeholder:text-[#A79E8E] outline-none focus:border-[#5D7050] focus:ring-1 focus:ring-[#5D7050]/25"
        />
        {(pending || notes !== savedNotes) && (
          <p className="mt-2 text-[10px] text-[#8A8072]">
            {pending ? "Saving…" : "Click outside to save"}
          </p>
        )}
      </div>
    </section>
  );
}

export function BookingDetailView({ booking }: BookingDetailViewProps) {
  const balanceSettled = booking.balanceDueRupees <= 0;

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-5">
      <div>
        <Link
          href="/admin/bookings"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8A8072] transition-colors hover:text-[#4A4235]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Bookings
        </Link>
        <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A79E8E]">
          {booking.bookingNumber}
        </p>
        <h1 className="admin-page-title mt-1">{booking.propertyName}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <BookingStatusControl bookingId={booking.id} initialStatus={booking.status} />
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ${
            balanceSettled
              ? "bg-[#D8E9DD] text-[#3E6B4C]"
              : "bg-[#F5E3CC] text-[#B36B1E]"
          }`}>
            Balance due: {INR.format(booking.balanceDueRupees)}
          </span>
          <SendConfirmationButton bookingId={booking.id} guestEmail={booking.guestEmail} />
          <Link
            href={`/admin/bookings/${booking.id}/invoice`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(38_18%_88%)] bg-white px-3 py-1.5 text-xs font-medium text-[#4A4235] transition-colors hover:bg-[hsl(38_30%_93%)]"
          >
            <Receipt className="h-3.5 w-3.5" />
            Invoice
          </Link>
          {booking.invoicePdfUrl && (
            <Link
              href={booking.invoicePdfUrl}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(38_18%_88%)] bg-white px-3 py-1.5 text-xs font-medium text-[#4A4235] transition-colors hover:bg-[hsl(38_30%_93%)]"
            >
              <Download className="h-3.5 w-3.5" />
              {booking.invoiceNumber ?? "Download PDF"}
            </Link>
          )}
          {booking.status !== "CANCELLED" && (
            <CancelBookingButton bookingId={booking.id} bookingNumber={booking.bookingNumber} />
          )}
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="grid min-w-0 gap-5">
          <GuestCard booking={booking} />
          <StayCard booking={booking} />
        </div>
        <div className="grid min-w-0 gap-5">
          <PricingCard booking={booking} />
          <PaymentLedger
            bookingId={booking.id}
            payments={booking.payments}
            finalAmountRupees={booking.finalAmountRupees}
            balanceDueRupees={booking.balanceDueRupees}
          />
          <ReviewRequestCard
            bookingId={booking.id}
            guestId={booking.guestId}
            hasCheckedOut={booking.hasCheckedOut}
            guestWhatsappOptIn={booking.guestWhatsappOptIn}
            reviewRequest={booking.reviewRequest}
          />
        </div>
      </div>

      <InternalNotes bookingId={booking.id} initialNotes={booking.internalNotes} />
    </div>
  );
}
