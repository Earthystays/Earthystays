"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";

export type BedroomDetailItem = { label: string; bedType?: string; ensuite?: boolean };

/**
 * Optional per-bedroom bed type + ensuite editor, feeding the guest-facing
 * Sleeping Arrangement cards. Follows the same hidden-JSON-input array
 * editor convention as FaqEditor (src/components/faq-editor.tsx).
 */
export function BedroomDetailsEditor({
  name,
  initial = [],
}: {
  name: string;
  initial?: BedroomDetailItem[];
}) {
  const [items, setItems] = useState<BedroomDetailItem[]>(initial);

  function add() {
    setItems((s) => [...s, { label: `Bedroom ${s.length + 1}`, bedType: "", ensuite: false }]);
  }
  function remove(i: number) {
    setItems((s) => s.filter((_, idx) => idx !== i));
  }
  function patch(i: number, patchObj: Partial<BedroomDetailItem>) {
    setItems((s) => s.map((it, idx) => (idx === i ? { ...it, ...patchObj } : it)));
  }

  return (
    <div className="grid gap-3">
      <input
        type="hidden"
        name={name}
        value={JSON.stringify(items.filter((i) => i.label.trim()))}
      />

      {items.length === 0 && (
        <p className="rounded-md border border-dashed border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
          No bedroom-by-bedroom details yet. The guest-facing page will just show
          the total bedroom/bathroom count until you add rows here.
        </p>
      )}

      <ul className="grid gap-2">
        {items.map((it, i) => (
          <li
            key={i}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-border/60 bg-card p-3"
          >
            <Input
              value={it.label}
              onChange={(e) => patch(i, { label: e.target.value })}
              placeholder="Bedroom 1"
              className="w-36"
            />
            <Input
              value={it.bedType ?? ""}
              onChange={(e) => patch(i, { bedType: e.target.value })}
              placeholder="Bed type — e.g. 1 King Bed"
              className="flex-1 min-w-48"
            />
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={!!it.ensuite}
                onChange={(e) => patch(i, { ensuite: e.target.checked })}
                className="h-4 w-4"
              />
              Attached bathroom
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
        {items.length === 0 ? "Add a bedroom" : "Add another bedroom"}
      </button>
    </div>
  );
}
