"use client";

import { useState, useTransition } from "react";
import { Check, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import type { BookingStatus } from "../bookings-table";
import { updateBookingStatusAction } from "../actions";

const STATUS_META: Record<
  BookingStatus,
  { label: string; dot: string; pill: string }
> = {
  TENTATIVE: {
    label: "Tentative",
    dot: "bg-[#8A6B5F]",
    pill: "bg-[#E5D5CD] text-[#8A6B5F]",
  },
  CONFIRMED: {
    label: "Confirmed",
    dot: "bg-[#3E6B4C]",
    pill: "bg-[#D8E9DD] text-[#3E6B4C]",
  },
  CHECKED_IN: {
    label: "Checked-in",
    dot: "bg-[#D9855A]",
    pill: "bg-[#F9DAC8] text-[#D9855A]",
  },
  CHECKED_OUT: {
    label: "Checked-out",
    dot: "bg-[#6B5091]",
    pill: "bg-[#EDE5F7] text-[#6B5091]",
  },
  CANCELLED: {
    label: "Cancelled",
    dot: "bg-[#B84A45]",
    pill: "bg-[#F6D8D4] text-[#B84A45]",
  },
  NO_SHOW: {
    label: "No-show",
    dot: "bg-[#B36B1E]",
    pill: "bg-[#F5E3CC] text-[#B36B1E]",
  },
};

const STATUSES: BookingStatus[] = [
  "TENTATIVE",
  "CONFIRMED",
  "CHECKED_IN",
  "CHECKED_OUT",
  "CANCELLED",
  "NO_SHOW",
];

export function BookingStatusControl({
  bookingId,
  initialStatus,
}: {
  bookingId: string;
  initialStatus: BookingStatus;
}) {
  const [status, setStatus] = useState<BookingStatus>(initialStatus);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function change(next: BookingStatus) {
    setOpen(false);
    if (next === status) return;

    const previous = status;
    setStatus(next);

    startTransition(async () => {
      const result = await updateBookingStatusAction(bookingId, next);
      if (!result.ok) {
        setStatus(previous);
        toast.error(result.error ?? "Could not update booking status");
      } else {
        toast.success(`Booking marked as ${STATUS_META[next].label}`);
      }
    });
  }

  const meta = STATUS_META[status];

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={pending}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition-opacity disabled:opacity-60 ${meta.pill}`}
      >
        <span className={`inline-block h-2 w-2 rounded-full ${meta.dot}`} />
        {meta.label}
        <ChevronDown className="h-3 w-3 opacity-60" />
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close status menu"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-30 cursor-default"
          />
          <ul
            role="listbox"
            aria-label="Booking status"
            className="absolute left-0 top-full z-40 mt-1 min-w-[180px] overflow-hidden rounded-xl border border-[hsl(38_18%_88%)] bg-white py-1 shadow-lg"
          >
            {STATUSES.map((next) => {
              const option = STATUS_META[next];
              const active = next === status;
              return (
                <li key={next} role="option" aria-selected={active}>
                  <button
                    type="button"
                    onClick={() => change(next)}
                    className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-[#2A2A2A] hover:bg-[hsl(38_30%_97%)] ${
                      active ? "bg-[hsl(38_30%_97%)]" : ""
                    }`}
                  >
                    <span className={`inline-block h-2 w-2 rounded-full ${option.dot}`} />
                    <span className="flex-1">{option.label}</span>
                    {active && <Check className="h-3.5 w-3.5 text-[#3E6B4C]" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

export { STATUS_META };
