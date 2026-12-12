"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus, ReceiptText } from "lucide-react";
import { recordBookingPaymentAction } from "../actions";

export type BookingPaymentEntry = {
  id: string;
  amountRupees: number;
  paidAt: string;
  method: "upi" | "bank_transfer" | "cash" | "payment_gateway" | "other";
  referenceId: string | null;
  notes: string | null;
};

export type PaymentLedgerProps = {
  bookingId: string;
  payments: BookingPaymentEntry[];
  finalAmountRupees: number;
  balanceDueRupees: number;
};

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const METHOD_LABEL: Record<BookingPaymentEntry["method"], string> = {
  upi: "UPI",
  bank_transfer: "Bank Transfer",
  cash: "Cash",
  payment_gateway: "Payment Gateway",
  other: "Other",
};

const DATE_SHORT = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
});

function formatDate(value: string): string {
  const date = new Date(value.length <= 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : DATE_SHORT.format(date);
}

function todayLocal(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function SubmitPaymentButton({ pending }: { pending: boolean }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex items-center justify-center gap-2 rounded-full bg-[#5D7050] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#4E6043] disabled:cursor-not-allowed disabled:opacity-60"
    >
      <Plus className="h-3.5 w-3.5" />
      {pending ? "Recording…" : "Record payment"}
    </button>
  );
}

export function PaymentLedger({
  bookingId,
  payments,
  finalAmountRupees,
  balanceDueRupees,
}: PaymentLedgerProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [paidAt, setPaidAt] = useState(todayLocal);

  function submitPayment(formData: FormData) {
    const amountRaw = String(formData.get("amount") ?? "").trim();
    const amountRupees = Number(amountRaw);

    if (!Number.isFinite(amountRupees) || amountRupees <= 0) {
      toast.error("Enter a payment amount greater than zero");
      return;
    }

    formData.set("amount", String(Math.round(amountRupees * 100)));
    formData.set("paidAt", paidAt);

    startTransition(async () => {
      const result = await recordBookingPaymentAction(bookingId, formData);
      if (!result.ok) {
        toast.error(result.error ?? "Could not record payment");
        return;
      }
      toast.success("Payment recorded");
      setFormOpen(false);
    });
  }

  const sortedPayments = [...payments].sort(
    (a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime(),
  );

  return (
    <section className="rounded-2xl border border-[hsl(38_18%_88%)] bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-[hsl(38_18%_92%)] px-5 py-4">
        <div>
          <h2 className="admin-card-title">Payment history</h2>
          <p className="mt-1 text-[11px] text-[#8A8072]">
            {payments.length} {payments.length === 1 ? "payment" : "payments"} recorded
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((value) => !value)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[hsl(38_18%_88%)] bg-white px-3 py-2 text-xs font-medium text-[#4A4235] transition-colors hover:bg-[hsl(38_30%_97%)]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add payment
        </button>
      </div>

      <div className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-[hsl(38_30%_97%)] p-3">
            <p className="text-[10px] font-medium uppercase tracking-wide text-[#8A8072]">Final amount</p>
            <p className="admin-numeric mt-1 text-sm font-semibold text-[#2A2A2A]">{INR.format(finalAmountRupees)}</p>
          </div>
          <div className="rounded-xl bg-[hsl(38_30%_97%)] p-3">
            <p className="text-[10px] font-medium uppercase tracking-wide text-[#8A8072]">Balance due</p>
            <p className={`admin-numeric mt-1 text-sm font-semibold ${balanceDueRupees <= 0 ? "text-[#3E6B4C]" : "text-[#B36B1E]"}`}>
              {INR.format(balanceDueRupees)}
            </p>
          </div>
        </div>

        {formOpen && (
          <form
            action={submitPayment}
            className="space-y-3 rounded-xl border border-[hsl(38_18%_88%)] bg-[hsl(38_30%_98%)] p-4"
          >
            <h3 className="text-xs font-semibold text-[#2A2A2A]">Record a payment</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-[11px] font-medium text-[#6F6659]">
                Amount (₹) *
                <input
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  placeholder="e.g. 15000"
                  className="w-full rounded-lg border border-[hsl(38_18%_88%)] bg-white px-3 py-2.5 text-xs text-[#2A2A2A] outline-none focus:border-[#5D7050] focus:ring-1 focus:ring-[#5D7050]/25"
                />
              </label>
              <label className="grid gap-1.5 text-[11px] font-medium text-[#6F6659]">
                Payment date *
                <input
                  type="date"
                  value={paidAt}
                  onChange={(event) => setPaidAt(event.target.value)}
                  required
                  className="w-full rounded-lg border border-[hsl(38_18%_88%)] bg-white px-3 py-2.5 text-xs text-[#2A2A2A] outline-none focus:border-[#5D7050] focus:ring-1 focus:ring-[#5D7050]/25"
                />
              </label>
              <label className="grid gap-1.5 text-[11px] font-medium text-[#6F6659]">
                Method *
                <select
                  name="method"
                  required
                  defaultValue="upi"
                  className="w-full rounded-lg border border-[hsl(38_18%_88%)] bg-white px-3 py-2.5 text-xs text-[#2A2A2A] outline-none focus:border-[#5D7050] focus:ring-1 focus:ring-[#5D7050]/25"
                >
                  <option value="upi">UPI</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cash">Cash</option>
                  <option value="payment_gateway">Payment Gateway</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="grid gap-1.5 text-[11px] font-medium text-[#6F6659]">
                Reference ID
                <input
                  name="referenceId"
                  type="text"
                  placeholder="Optional transaction reference"
                  className="w-full rounded-lg border border-[hsl(38_18%_88%)] bg-white px-3 py-2.5 text-xs text-[#2A2A2A] outline-none focus:border-[#5D7050] focus:ring-1 focus:ring-[#5D7050]/25"
                />
              </label>
            </div>
            <label className="grid gap-1.5 text-[11px] font-medium text-[#6F6659]">
              Internal notes
              <textarea
                name="notes"
                rows={2}
                placeholder="Optional payment note"
                className="w-full resize-y rounded-lg border border-[hsl(38_18%_88%)] bg-white px-3 py-2.5 text-xs text-[#2A2A2A] outline-none focus:border-[#5D7050] focus:ring-1 focus:ring-[#5D7050]/25"
              />
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-full px-4 py-2.5 text-xs font-medium text-[#8A8072] hover:bg-[hsl(38_30%_93%)]"
              >
                Cancel
              </button>
              <SubmitPaymentButton pending={pending} />
            </div>
            {pending && <p className="text-[10px] text-[#8A8072]">Saving payment…</p>}
          </form>
        )}

        {sortedPayments.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-7 text-center">
            <ReceiptText className="h-7 w-7 text-[#B7AD9D]" strokeWidth={1.5} />
            <p className="text-xs text-[#8A8072]">No payments recorded yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-[hsl(38_18%_94%)]">
            {sortedPayments.map((payment) => (
              <div key={payment.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-[#2A2A2A]">{METHOD_LABEL[payment.method]}</span>
                    <span className="rounded-full bg-[hsl(38_30%_96%)] px-2 py-0.5 text-[10px] text-[#8A8072]">
                      {formatDate(payment.paidAt)}
                    </span>
                  </div>
                  {payment.referenceId && (
                    <p className="mt-1 break-all font-mono text-[10px] text-[#8A8072]">{payment.referenceId}</p>
                  )}
                  {payment.notes && (
                    <p className="mt-1 whitespace-pre-wrap text-[11px] text-[#8A8072]">{payment.notes}</p>
                  )}
                </div>
                <p className="admin-numeric whitespace-nowrap text-right text-sm font-semibold text-[#2A2A2A]">
                  {INR.format(payment.amountRupees)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
