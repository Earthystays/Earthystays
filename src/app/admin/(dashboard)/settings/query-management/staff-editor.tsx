"use client";

import { useRef, useTransition } from "react";
import { toast } from "sonner";
import { Plus, Star } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { createStaffAction, setStaffActiveAction, setDefaultWebsiteLeadStaffAction } from "./actions";

export type StaffRow = {
  id: string;
  name: string;
  email: string | null;
  isActive: boolean;
  isDefaultForWebsiteLeads: boolean;
};

export function StaffEditor({ initial }: { initial: StaffRow[] }) {
  const [pending, start] = useTransition();
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  function add() {
    const name = nameRef.current?.value.trim();
    if (!name) return;
    const email = emailRef.current?.value.trim();
    start(async () => {
      const res = await createStaffAction({ name, email });
      if (!res.ok) {
        toast.error(res.error ?? "Could not add staff member");
        return;
      }
      toast.success(`${name} added`);
      if (nameRef.current) nameRef.current.value = "";
      if (emailRef.current) emailRef.current.value = "";
    });
  }

  function toggle(id: string, next: boolean) {
    start(async () => {
      const res = await setStaffActiveAction(id, next);
      if (!res.ok) toast.error(res.error ?? "Could not update");
    });
  }

  function setDefault(id: string, isCurrentlyDefault: boolean) {
    start(async () => {
      const res = await setDefaultWebsiteLeadStaffAction(isCurrentlyDefault ? null : id);
      if (!res.ok) {
        toast.error(res.error ?? "Could not update");
        return;
      }
      toast.success(isCurrentlyDefault ? "Default website assignee cleared" : "Set as default website assignee");
    });
  }

  return (
    <div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1">
          <label className="text-xs text-muted-foreground">Name</label>
          <Input ref={nameRef} placeholder="e.g. Ankit" className="w-44" />
        </div>
        <div className="grid gap-1">
          <label className="text-xs text-muted-foreground">Email (optional)</label>
          <Input ref={emailRef} type="email" className="w-56" />
        </div>
        <Button type="button" onClick={add} disabled={pending} size="sm">
          <Plus className="h-3.5 w-3.5" /> Add
        </Button>
      </div>

      <ul className="mt-5 divide-y divide-border rounded-lg border border-border">
        {initial.length === 0 && (
          <li className="px-4 py-3 text-sm text-muted-foreground">No staff added yet.</li>
        )}
        {initial.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div>
              <p className="text-sm font-medium">{s.name}</p>
              {s.email && <p className="text-xs text-muted-foreground">{s.email}</p>}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDefault(s.id, s.isDefaultForWebsiteLeads)}
                disabled={pending}
                title="Default assignee for new website enquiries"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  s.isDefaultForWebsiteLeads
                    ? "bg-[#F5E3CC] text-[#B36B1E]"
                    : "bg-transparent text-[#A79E8E] hover:bg-[hsl(38_30%_93%)]"
                }`}
              >
                <Star className="h-3 w-3" fill={s.isDefaultForWebsiteLeads ? "currentColor" : "none"} />
                Website default
              </button>
              <button
                type="button"
                onClick={() => toggle(s.id, !s.isActive)}
                disabled={pending}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  s.isActive ? "bg-[#D8E9DD] text-[#3E6B4C]" : "bg-[#E5D5CD] text-[#8A6B5F]"
                }`}
              >
                {s.isActive ? "Active" : "Inactive"}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
