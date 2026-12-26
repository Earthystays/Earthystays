"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";

export type RefundTierItem = { daysBeforeCheckIn: string; refundPercent: string };

/**
 * Optional structured refund timeline for the Cancellation Policy modal.
 * Each row is a threshold: "once you're at least N days before check-in,
 * this refund % applies." Values are kept as strings (same as other numeric
 * fields in this form, e.g. bedrooms) so an in-progress/invalid number
 * doesn't get silently coerced while typing. Follows the FaqEditor array
 * editor convention (src/components/faq-editor.tsx).
 */
export function RefundTiersEditor({
  name,
  initial = [],
}: {
  name: string;
  initial?: { daysBeforeCheckIn: number; refundPercent: number }[];
}) {
  const [items, setItems] = useState<RefundTierItem[]>(
    initial.map((t) => ({
      daysBeforeCheckIn: String(t.daysBeforeCheckIn),
      refundPercent: String(t.refundPercent),
    })),
  );

  function add() {
    setItems((s) => [...s, { daysBeforeCheckIn: "", refundPercent: "" }]);
  }
  function remove(i: number) {
    setItems((s) => s.filter((_, idx) => idx !== i));
  }
  function patch(i: number, patchObj: Partial<RefundTierItem>) {
    setItems((s) => s.map((it, idx) => (idx === i ? { ...it, ...patchObj } : it)));
  }

  const validItems = items
    .filter((i) => i.daysBeforeCheckIn.trim() !== "" && i.refundPercent.trim() !== "")
    .map((i) => ({
      daysBeforeCheckIn: Number(i.daysBeforeCheckIn),
      refundPercent: Number(i.refundPercent),
    }));

  return (
    <div className="grid gap-3">
      <input type="hidden" name={name} value={JSON.stringify(validItems)} />

      {items.length === 0 && (
        <p className="rounded-md border border-dashed border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
          No refund timeline yet — the Cancellation Policy modal will just show
          the description above. Add rows here for a visual tiered timeline
          (e.g. 95% refund at 45+ days, 0% below 15 days).
        </p>
      )}

      <ul className="grid gap-2">
        {items.map((it, i) => (
          <li
            key={i}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-border/60 bg-card p-3"
          >
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Input
                type="number"
                min={0}
                value={it.daysBeforeCheckIn}
                onChange={(e) => patch(i, { daysBeforeCheckIn: e.target.value })}
                placeholder="45"
                className="w-24"
              />
              days before check-in
            </label>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Input
                type="number"
                min={0}
                max={100}
                value={it.refundPercent}
                onChange={(e) => patch(i, { refundPercent: e.target.value })}
                placeholder="95"
                className="w-24"
              />
              % refund
            </label>
            <button
              type="button"
              onClick={() => remove(i)}
              className="ml-auto inline-flex items-center gap-1 text-xs text-destructive hover:underline"
            >
              <Trash2 className="h-3 w-3" /> Remove
            </button>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={add}
        className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border bg-card px-4 py-1.5 text-sm hover:bg-muted"
      >
        <Plus className="h-3.5 w-3.5" />
        {items.length === 0 ? "Add a refund tier" : "Add another tier"}
      </button>
    </div>
  );
}
