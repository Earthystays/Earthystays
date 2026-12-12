"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { setPropertyBookableAction } from "../../actions";

export function BookableToggle({
  slug,
  initialBookable,
}: {
  slug: string;
  /** null = no properties row exists for this slug yet (not imported). */
  initialBookable: boolean | null;
}) {
  const [enabled, setEnabled] = useState(initialBookable ?? false);
  const [savedEnabled, setSavedEnabled] = useState(initialBookable ?? false);
  const [pending, startTransition] = useTransition();
  const notImported = initialBookable === null;
  const dirty = enabled !== savedEnabled;

  function save() {
    startTransition(async () => {
      const result = await setPropertyBookableAction(slug, enabled);
      if (!result.ok) {
        toast.error(result.error);
      } else {
        setSavedEnabled(enabled);
        toast.success(enabled ? "Property is now bookable in Admin Bookings" : "Property removed from Admin Bookings");
      }
    });
  }

  return (
    <section className="mt-6 rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="admin-card-title text-base">Bookable in Admin Bookings</h2>
          <p className="mt-1 text-xs text-[#8A8072]">Allow bookings for this property</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          disabled={notImported || pending}
          onClick={() => setEnabled((v) => !v)}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            enabled ? "bg-[#5D7050]" : "bg-[hsl(38_18%_85%)]"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
              enabled ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>

      {notImported ? (
        <p className="mt-3 rounded-lg bg-[#F5E3CC] px-3 py-2 text-[11px] text-[#B36B1E]">
          This property hasn&apos;t been imported into the booking system yet — run the data import before enabling it here.
        </p>
      ) : (
        <p className="mt-3 text-[11px] text-[#8A8072]">
          When enabled, this property can appear in the Create Booking property selector.
          Independent of website publication and homepage visibility above.
        </p>
      )}

      {!notImported && (
        <div className="mt-4 flex items-center justify-end gap-3">
          {dirty && !pending && (
            <span className="text-[11px] text-[#8A8072]">Unsaved change</span>
          )}
          <button
            type="button"
            onClick={save}
            disabled={pending || !dirty}
            className="inline-flex items-center gap-2 rounded-full bg-[#5D7050] px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save
          </button>
        </div>
      )}
    </section>
  );
}
