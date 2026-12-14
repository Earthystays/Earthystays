"use client";

import { Printer } from "lucide-react";

export type InvoicePayment = {
  id: string;
  amountRupees: number;
  paidAt: string;
  method: "upi" | "bank_transfer" | "cash" | "payment_gateway" | "other";
  referenceId: string | null;
};

export type InvoiceData = {
  bookingNumber: string;
  issuedOn: string;
  bookedOn: string;

  guestName: string;
  guestPhone: string | null;
  guestEmail: string | null;
  guestAddress: string | null;

  propertyName: string;
  propertyPlace: string | null;
  checkIn: string;
  checkOut: string;
  nights: number;
  guestsSummary: string;

  accommodationAmountRupees: number;
  discountRupees: number;
  additionalChargesRupees: number;
  securityDepositRupees: number;
  /** 0 for every invoice without GST — the GST/taxable lines only render when this is > 0. */
  gstRateBps: number;
  taxableAmountRupees: number | null;
  gstAmountRupees: number | null;
  finalAmountRupees: number;
  balanceDueRupees: number;

  payments: InvoicePayment[];
};

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const DATE_LONG = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });

const METHOD_LABEL: Record<InvoicePayment["method"], string> = {
  upi: "UPI",
  bank_transfer: "Bank Transfer",
  cash: "Cash",
  payment_gateway: "Payment Gateway",
  other: "Other",
};

function formatDate(value: string): string {
  if (!value) return "—";
  const date = new Date(value.length <= 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : DATE_LONG.format(date);
}

function LineRow({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2 text-sm">
      <span className={muted ? "text-[#8A8072]" : "text-[#2A2A2A]"}>{label}</span>
      <span className={`admin-numeric ${muted ? "text-[#8A8072]" : "font-medium text-[#2A2A2A]"}`}>{value}</span>
    </div>
  );
}

export function InvoiceView({ data }: { data: InvoiceData }) {
  const paidSoFarRupees = data.finalAmountRupees - data.balanceDueRupees;
  const hasGst = data.gstRateBps > 0 && data.taxableAmountRupees != null && data.gstAmountRupees != null;
  const gstPercent = (data.gstRateBps / 100).toFixed(2).replace(/\.00$/, "");

  return (
    <div className="print:bg-white print:p-0">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center justify-end gap-3 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-full bg-[#5D7050] px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save as PDF
          </button>
        </div>

        <div className="rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-8 print:rounded-none print:border-0 print:p-0 sm:p-10">
          <div className="flex items-start justify-between gap-6 border-b border-[hsl(38_18%_90%)] pb-6">
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element -- print-reliable plain <img>, not performance-critical */}
              <img src="/brand/logo.png" alt="Earthy Stays" className="h-14 w-auto" />
              <p className="mt-2 text-xs text-[#8A8072]">earthystays.com</p>
            </div>
            <div className="text-right">
              <p className="admin-card-title">Invoice</p>
              <p className="admin-numeric mt-1 text-xs text-[#8A8072]">{data.bookingNumber}</p>
              <p className="mt-1 text-xs text-[#8A8072]">Issued {formatDate(data.issuedOn)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 border-b border-[hsl(38_18%_90%)] py-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A79E8E]">Billed to</p>
              <p className="mt-2 text-sm font-semibold text-[#2A2A2A]">{data.guestName}</p>
              {data.guestPhone && <p className="mt-1 text-xs text-[#8A8072]">{data.guestPhone}</p>}
              {data.guestEmail && <p className="mt-0.5 text-xs text-[#8A8072]">{data.guestEmail}</p>}
              {data.guestAddress && <p className="mt-0.5 text-xs text-[#8A8072]">{data.guestAddress}</p>}
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A79E8E]">Stay</p>
              <p className="mt-2 text-sm font-semibold text-[#2A2A2A]">{data.propertyName}</p>
              {data.propertyPlace && <p className="mt-1 text-xs text-[#8A8072]">{data.propertyPlace}</p>}
              <p className="mt-1 text-xs text-[#8A8072]">
                {formatDate(data.checkIn)} – {formatDate(data.checkOut)} · {data.nights} night{data.nights === 1 ? "" : "s"}
              </p>
              <p className="mt-0.5 text-xs text-[#8A8072]">{data.guestsSummary}</p>
            </div>
          </div>

          <div className="py-6">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A79E8E]">Charges</p>
            <LineRow label="Accommodation" value={INR.format(data.accommodationAmountRupees)} />
            {data.discountRupees > 0 && (
              <LineRow label="Discount" value={`−${INR.format(data.discountRupees)}`} />
            )}
            {data.additionalChargesRupees > 0 && (
              <LineRow label="Additional charges" value={INR.format(data.additionalChargesRupees)} />
            )}
            {hasGst && (
              <>
                <div className="mt-1 flex items-center justify-between gap-4 border-t border-[hsl(38_18%_90%)] pt-2">
                  <span className="text-xs font-medium text-[#8A8072]">Taxable amount</span>
                  <span className="admin-numeric text-xs font-medium text-[#2A2A2A]">{INR.format(data.taxableAmountRupees!)}</span>
                </div>
                <LineRow label={`GST (${gstPercent}%)`} value={INR.format(data.gstAmountRupees!)} />
              </>
            )}
            <div className="mt-2 flex items-center justify-between gap-4 border-t border-[hsl(38_18%_90%)] pt-3">
              <span className="text-sm font-semibold text-[#2A2A2A]">Total</span>
              <span className="admin-numeric text-base font-semibold text-[#2A2A2A]">{INR.format(data.finalAmountRupees)}</span>
            </div>
            {data.securityDepositRupees > 0 && (
              <p className="mt-2 text-xs text-[#8A8072]">
                Plus a refundable security deposit of {INR.format(data.securityDepositRupees)}, collected separately and not included in the total above.
              </p>
            )}
          </div>

          {data.payments.length > 0 && (
            <div className="border-t border-[hsl(38_18%_90%)] py-6">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A79E8E]">Payments received</p>
              {data.payments.map((p) => (
                <LineRow
                  key={p.id}
                  muted
                  label={`${formatDate(p.paidAt)} · ${METHOD_LABEL[p.method]}${p.referenceId ? ` (${p.referenceId})` : ""}`}
                  value={INR.format(p.amountRupees)}
                />
              ))}
              <div className="mt-2 flex items-center justify-between gap-4 border-t border-[hsl(38_18%_90%)] pt-3">
                <span className="text-sm font-semibold text-[#2A2A2A]">Total paid</span>
                <span className="admin-numeric text-sm font-semibold text-[#3E6B4C]">{INR.format(paidSoFarRupees)}</span>
              </div>
            </div>
          )}

          <div className={`rounded-xl p-5 ${data.balanceDueRupees > 0 ? "bg-[#F5E3CC]" : "bg-[#D8E9DD]"}`}>
            <div className="flex items-center justify-between gap-4">
              <span className={`text-sm font-semibold ${data.balanceDueRupees > 0 ? "text-[#B36B1E]" : "text-[#3E6B4C]"}`}>
                {data.balanceDueRupees > 0 ? "Balance due" : "Fully paid"}
              </span>
              <span className={`admin-numeric text-lg font-semibold ${data.balanceDueRupees > 0 ? "text-[#B36B1E]" : "text-[#3E6B4C]"}`}>
                {INR.format(Math.max(data.balanceDueRupees, 0))}
              </span>
            </div>
          </div>

          <p className="mt-8 text-center text-xs text-[#8A8072]">Thank you for choosing Earthy Stays.</p>
        </div>
      </div>
    </div>
  );
}
