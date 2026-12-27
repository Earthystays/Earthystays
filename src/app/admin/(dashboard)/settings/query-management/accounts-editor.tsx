"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createCommunicationAccountAction, setCommunicationAccountActiveAction } from "./actions";
import type { StaffRow } from "./staff-editor";

export type AccountRow = {
  id: string;
  name: string;
  kind: "whatsapp" | "instagram";
  displayIdentifier: string | null;
  isActive: boolean;
  responsibleStaffId: string | null;
  cloudApiEnabled: boolean;
};

export function AccountsEditor({ initial, staff }: { initial: AccountRow[]; staff: StaffRow[] }) {
  const [pending, start] = useTransition();
  const [kind, setKind] = useState<"whatsapp" | "instagram">("whatsapp");
  const [staffId, setStaffId] = useState<string | undefined>(undefined);
  const nameRef = useRef<HTMLInputElement>(null);
  const identifierRef = useRef<HTMLInputElement>(null);
  const cloudApiPhoneNumberIdRef = useRef<HTMLInputElement>(null);

  const staffById = new Map(staff.map((s) => [s.id, s]));

  function add() {
    const name = nameRef.current?.value.trim();
    if (!name) return;
    const displayIdentifier = identifierRef.current?.value.trim();
    const cloudApiPhoneNumberId = cloudApiPhoneNumberIdRef.current?.value.trim();
    start(async () => {
      const res = await createCommunicationAccountAction({
        name,
        kind,
        displayIdentifier,
        responsibleStaffId: staffId,
        cloudApiPhoneNumberId,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Could not add account");
        return;
      }
      toast.success(`${name} added`);
      if (nameRef.current) nameRef.current.value = "";
      if (identifierRef.current) identifierRef.current.value = "";
      if (cloudApiPhoneNumberIdRef.current) cloudApiPhoneNumberIdRef.current.value = "";
    });
  }

  function toggle(id: string, next: boolean) {
    start(async () => {
      const res = await setCommunicationAccountActiveAction(id, next);
      if (!res.ok) toast.error(res.error ?? "Could not update");
    });
  }

  return (
    <div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1">
          <label className="text-xs text-muted-foreground">Platform</label>
          <Select value={kind} onValueChange={(v) => v && setKind(v as "whatsapp" | "instagram")}>
            <SelectTrigger className="w-36">
              <SelectValue>{(v: "whatsapp" | "instagram") => (v === "whatsapp" ? "WhatsApp" : "Instagram")}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="whatsapp">WhatsApp</SelectItem>
              <SelectItem value="instagram">Instagram</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1">
          <label className="text-xs text-muted-foreground">Name</label>
          <Input ref={nameRef} placeholder="e.g. WhatsApp 1 – Main Reservations" className="w-64" />
        </div>
        <div className="grid gap-1">
          <label className="text-xs text-muted-foreground">Phone / handle</label>
          <Input ref={identifierRef} className="w-44" />
        </div>
        {kind === "whatsapp" && (
          <div className="grid gap-1">
            <label className="text-xs text-muted-foreground">Cloud API Phone Number ID (optional)</label>
            <Input ref={cloudApiPhoneNumberIdRef} placeholder="Only for the Cloud API pilot number" className="w-56" />
          </div>
        )}
        <div className="grid gap-1">
          <label className="text-xs text-muted-foreground">Responsible staff</label>
          <Select value={staffId} onValueChange={(v) => setStaffId(v ?? undefined)}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Unassigned">
                {(v: string | null) => (v ? (staffById.get(v)?.name ?? v) : "Unassigned")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {staff.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button type="button" onClick={add} disabled={pending} size="sm">
          <Plus className="h-3.5 w-3.5" /> Add
        </Button>
      </div>

      <ul className="mt-5 divide-y divide-border rounded-lg border border-border">
        {initial.length === 0 && (
          <li className="px-4 py-3 text-sm text-muted-foreground">No accounts added yet.</li>
        )}
        {initial.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div>
              <p className="text-sm font-medium">
                {a.name} <span className="text-xs font-normal text-muted-foreground">({a.kind})</span>
                {a.cloudApiEnabled && (
                  <span className="ml-2 rounded-full bg-[#D8E9DD] px-2 py-0.5 text-[10px] font-medium text-[#3E6B4C]">
                    Cloud API connected
                  </span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                {a.displayIdentifier || "—"}
                {a.responsibleStaffId && ` · ${staffById.get(a.responsibleStaffId)?.name ?? ""}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => toggle(a.id, !a.isActive)}
              disabled={pending}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                a.isActive ? "bg-[#D8E9DD] text-[#3E6B4C]" : "bg-[#E5D5CD] text-[#8A6B5F]"
              }`}
            >
              {a.isActive ? "Active" : "Inactive"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
