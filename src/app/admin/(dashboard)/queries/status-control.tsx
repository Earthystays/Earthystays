"use client";

import { useState, useTransition } from "react";
import { Check, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { updateLeadStatusAction } from "./actions";
import { STATUS_ORDER, STATUS_LABEL, STATUS_DOT, STATUS_PILL, type LeadStatus } from "./lead-meta";

export function LeadStatusControl({ id, initialStatus }: { id: string; initialStatus: LeadStatus }) {
  const [status, setStatus] = useState<LeadStatus>(initialStatus);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function change(next: LeadStatus) {
    setOpen(false);
    if (next === status) return;
    const prev = status;
    setStatus(next);
    start(async () => {
      const res = await updateLeadStatusAction(id, next);
      if (!res.ok) {
        setStatus(prev);
        toast.error(res.error ?? "Could not update");
      } else {
        toast.success(`Marked as ${STATUS_LABEL[next]}`);
      }
    });
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={pending}
        className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-[11px] font-medium ${STATUS_PILL[status]}`}
      >
        <span className={`inline-block h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} />
        {STATUS_LABEL[status]}
        <ChevronDown className="h-3 w-3 opacity-60" />
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-30 cursor-default"
          />
          <ul className="absolute left-0 top-full z-40 mt-1 min-w-[190px] overflow-hidden rounded-lg border border-[hsl(38_18%_88%)] bg-white shadow-lg">
            {STATUS_ORDER.map((s) => {
              const active = s === status;
              return (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => change(s)}
                    className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-[hsl(38_30%_96%)] ${
                      active ? "bg-[hsl(38_30%_94%)]" : ""
                    }`}
                  >
                    <span className={`inline-block h-2 w-2 rounded-full ${STATUS_DOT[s]}`} />
                    <span className="flex-1">{STATUS_LABEL[s]}</span>
                    {active && <Check className="h-3.5 w-3.5 text-[#2A2A2A]" />}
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
