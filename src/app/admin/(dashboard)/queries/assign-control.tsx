"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { assignLeadAction } from "./actions";

export type StaffOption = { id: string; name: string };

export function LeadAssignControl({
  leadId,
  staff,
  initialStaffId,
}: {
  leadId: string;
  staff: StaffOption[];
  initialStaffId: string | null;
}) {
  const [staffId, setStaffId] = useState<string | null>(initialStaffId);
  const [pending, start] = useTransition();

  function change(next: string | null) {
    const prev = staffId;
    setStaffId(next);
    start(async () => {
      const res = await assignLeadAction(leadId, next);
      if (!res.ok) {
        setStaffId(prev);
        toast.error(res.error ?? "Could not assign");
      } else {
        const name = staff.find((s) => s.id === next)?.name;
        toast.success(name ? `Assigned to ${name}` : "Unassigned");
      }
    });
  }

  return (
    <Select
      value={staffId ?? "__unassigned"}
      onValueChange={(v) => change(v === "__unassigned" ? null : v)}
    >
      <SelectTrigger className="h-8 w-[160px] text-xs" disabled={pending}>
        <SelectValue placeholder="Unassigned">
          {(value: string) => (value === "__unassigned" ? "Unassigned" : (staff.find((s) => s.id === value)?.name ?? "Unassigned"))}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__unassigned">Unassigned</SelectItem>
        {staff.map((s) => (
          <SelectItem key={s.id} value={s.id}>
            {s.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
