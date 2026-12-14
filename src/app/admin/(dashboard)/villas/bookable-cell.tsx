"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { setPropertyBookableAction } from "./actions";

/**
 * Compact inline version of the villa edit page's BookableToggle, surfaced
 * directly in the properties list so an admin can see — and fix — at a
 * glance which live properties are missing `is_bookable` (the usual reason
 * a property silently never shows up in the New Booking property picker),
 * without opening each property's edit page one at a time.
 */
export function BookableCell({
  slug,
  /** null = no properties row exists for this slug yet (not imported). */
  initialBookable,
}: {
  slug: string;
  initialBookable: boolean | null;
}) {
  const [enabled, setEnabled] = useState(initialBookable ?? false);
  const [pending, startTransition] = useTransition();
  const notImported = initialBookable === null;

  function toggle() {
    const next = !enabled;
    startTransition(async () => {
      const result = await setPropertyBookableAction(slug, next);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setEnabled(next);
      toast.success(next ? "Now bookable in Admin Bookings" : "Removed from Admin Bookings");
    });
  }

  if (notImported) {
    return (
      <span title="Not imported into the booking system yet" className="text-xs italic text-muted-foreground">
        Not imported
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      title={enabled ? "Bookable in Admin Bookings — click to disable" : "Not bookable — click to enable"}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        enabled
          ? "border-[#5D7050]/30 bg-[#D8E9DD] text-[#3E6B4C] hover:bg-[#c9e2d0]"
          : "border-[#B36B1E]/30 bg-[#F5E3CC] text-[#B36B1E] hover:bg-[#f0d8b3]"
      }`}
    >
      {pending && <Loader2 className="h-3 w-3 animate-spin" />}
      {enabled ? "Bookable" : "Not bookable"}
    </button>
  );
}
