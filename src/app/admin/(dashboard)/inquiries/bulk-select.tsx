"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import type { InquiryStatus } from "@/app/api/inquiries/route";
import { updateInquiryStatusBulk } from "./actions";
import { STATUS_META, STATUSES } from "./status-control";

type SelectionContextValue = {
  selected: Set<string>;
  toggle: (id: string) => void;
  toggleAll: (ids: string[]) => void;
  clear: () => void;
};

const SelectionContext = createContext<SelectionContextValue | null>(null);

export function SelectionProvider({ children }: { children: React.ReactNode }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll(ids: string[]) {
    setSelected((prev) => {
      const allSelected = ids.length > 0 && ids.every((id) => prev.has(id));
      return allSelected ? new Set() : new Set(ids);
    });
  }

  function clear() {
    setSelected(new Set());
  }

  return (
    <SelectionContext.Provider value={{ selected, toggle, toggleAll, clear }}>
      {children}
    </SelectionContext.Provider>
  );
}

function useSelection(): SelectionContextValue {
  const ctx = useContext(SelectionContext);
  if (!ctx) throw new Error("useSelection must be used within a SelectionProvider");
  return ctx;
}

/** Per-row checkbox — sits in its own cell, outside the row's navigation link. */
export function RowCheckbox({ id, label }: { id: string; label: string }) {
  const { selected, toggle } = useSelection();
  return (
    <input
      type="checkbox"
      checked={selected.has(id)}
      onChange={() => toggle(id)}
      aria-label={`Select ${label}`}
      className="h-4 w-4 cursor-pointer rounded border-[hsl(38_18%_80%)] accent-[#3E4A3A]"
    />
  );
}

/** Header checkbox — selects/clears every currently-filtered row. */
export function SelectAllCheckbox({ ids }: { ids: string[] }) {
  const { selected, toggleAll } = useSelection();
  const ref = useRef<HTMLInputElement>(null);
  const allSelected = ids.length > 0 && ids.every((id) => selected.has(id));
  const someSelected = !allSelected && ids.some((id) => selected.has(id));

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = someSelected;
  }, [someSelected]);

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={allSelected}
      onChange={() => toggleAll(ids)}
      aria-label="Select all inquiries"
      className="h-4 w-4 cursor-pointer rounded border-[hsl(38_18%_80%)] accent-[#3E4A3A]"
    />
  );
}

/** Floating action bar — appears once at least one row is selected. */
export function BulkActionBar() {
  const { selected, clear } = useSelection();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const count = selected.size;

  if (count === 0) return null;

  function applyStatus(status: InquiryStatus) {
    setOpen(false);
    const ids = Array.from(selected);
    start(async () => {
      const res = await updateInquiryStatusBulk(ids, status);
      if (!res.ok) {
        toast.error(res.error ?? "Could not update");
        return;
      }
      toast.success(
        `Moved ${res.updated} inquir${res.updated === 1 ? "y" : "ies"} to ${STATUS_META[status].label}`,
      );
      clear();
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[hsl(38_18%_88%)] bg-[#2A2A2A] px-4 py-2.5 text-white">
      <div className="flex items-center gap-3">
        <span className="admin-numeric text-xs font-medium">
          {count} selected
        </span>
        <button
          type="button"
          onClick={clear}
          disabled={pending}
          className="text-[11px] text-white/60 hover:text-white disabled:opacity-50"
        >
          Clear
        </button>
      </div>
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          disabled={pending}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-white/20 disabled:opacity-50"
        >
          {pending ? "Moving…" : "Move to"}
          <ChevronDown className="h-3.5 w-3.5" />
        </button>

        {open && (
          <>
            <button
              type="button"
              aria-label="Close"
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-30 cursor-default"
            />
            <ul className="absolute right-0 top-full z-40 mt-1 min-w-[170px] overflow-hidden rounded-lg border border-border bg-card text-left shadow-lg">
              {STATUSES.map((s) => {
                const m = STATUS_META[s];
                return (
                  <li key={s}>
                    <button
                      type="button"
                      onClick={() => applyStatus(s)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-[#2A2A2A] hover:bg-muted"
                    >
                      <span className={`inline-block h-2 w-2 rounded-full ${m.dot}`} />
                      {m.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
