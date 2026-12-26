"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createLeadSchema } from "@/lib/queries/validation";
import { CHANNELS, CHANNEL_LABEL, type LeadChannel } from "../lead-meta";
import { createLeadAction, checkDuplicateLeadAction } from "../actions";
import type { LeadRow } from "@/db/schema";

type StaffOption = { id: string; name: string };
type AccountOption = { id: string; name: string; kind: "whatsapp" | "instagram" };

const PROPERTY_TYPES = ["villa", "apartment", "hotel", "hostel"] as const;

/** Raw form field shape (everything typed through <input>/<select> as
 *  strings/booleans) — distinct from CreateLeadInput, which is the
 *  post-validation, coerced shape createLeadSchema produces. Validating by
 *  hand with safeParse on submit (rather than wiring zodResolver into
 *  useForm) sidesteps that input/output type split entirely. */
type FormValues = {
  guestName: string;
  phone: string;
  email?: string;
  channel: LeadChannel;
  communicationAccountId?: string;
  checkIn?: string;
  checkOut?: string;
  adultsCount?: string;
  childrenCount?: string;
  budgetPerNightRupees?: string;
  preferredLocation?: string;
  propertyType?: (typeof PROPERTY_TYPES)[number];
  bedrooms?: string;
  privatePoolRequired?: boolean;
  petFriendly?: boolean;
  specialRequirements?: string;
  assignedStaffId?: string;
  internalNotes?: string;
};

export function AddEnquiryForm({ staff, accounts }: { staff: StaffOption[]; accounts: AccountOption[] }) {
  const router = useRouter();
  const [submitting, startSubmit] = useTransition();
  const [checkingDupe, startDupeCheck] = useTransition();
  const [duplicates, setDuplicates] = useState<LeadRow[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const { register, handleSubmit, watch, setValue } = useForm<FormValues>({
    defaultValues: { channel: "whatsapp", privatePoolRequired: false, petFriendly: false },
  });

  const channel = watch("channel");
  const accountOptions = accounts.filter((a) => a.kind === channel);

  function onPhoneBlur(phone: string) {
    if (phone.trim().length < 7) {
      setDuplicates([]);
      return;
    }
    startDupeCheck(async () => {
      setDuplicates(await checkDuplicateLeadAction(phone));
    });
  }

  function onSubmit(values: FormValues) {
    setFormError(null);
    const parsed = createLeadSchema.safeParse(values);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Check the form for errors");
      return;
    }
    startSubmit(async () => {
      const res = await createLeadAction(parsed.data);
      if (!res.ok) {
        toast.error(res.error ?? "Could not create enquiry");
        return;
      }
      toast.success(`Enquiry ${res.leadNumber} created`);
      router.push("/admin/queries");
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-5">
      {formError && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {formError}
        </p>
      )}

      {duplicates.length > 0 && (
        <div className="flex gap-2 rounded-lg border border-[#E8C9A0] bg-[#FBF2E2] px-3 py-2.5 text-xs text-[#8E6B45]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">
              {duplicates.length} possible duplicate{duplicates.length === 1 ? "" : "s"} with this phone number:
            </p>
            <ul className="mt-1 space-y-0.5">
              {duplicates.map((d) => (
                <li key={d.id}>
                  {d.guestName} — {d.leadNumber} ({d.status})
                </li>
              ))}
            </ul>
            <p className="mt-1">Submitting below still creates a separate enquiry.</p>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="guestName">Guest name</Label>
          <Input id="guestName" {...register("guestName", { required: true })} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="phone">Phone number</Label>
          <Input id="phone" {...register("phone", { required: true, onBlur: (e) => onPhoneBlur(e.target.value) })} />
          {checkingDupe && <p className="text-[11px] text-muted-foreground">Checking for duplicates…</p>}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="email">Email (optional)</Label>
          <Input id="email" type="email" {...register("email")} />
        </div>
        <div className="grid gap-1.5">
          <Label>Source channel</Label>
          <Select value={channel} onValueChange={(v) => v && setValue("channel", v as LeadChannel)}>
            <SelectTrigger>
              <SelectValue>{(v: LeadChannel) => CHANNEL_LABEL[v]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {CHANNELS.map((c) => (
                <SelectItem key={c} value={c}>
                  {CHANNEL_LABEL[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {(channel === "whatsapp" || channel === "instagram") && accountOptions.length > 0 && (
        <div className="grid gap-1.5">
          <Label>Source account</Label>
          <Select value={watch("communicationAccountId")} onValueChange={(v) => setValue("communicationAccountId", v ?? undefined)}>
            <SelectTrigger>
              <SelectValue placeholder="Which account did this come in on?">
                {(v: string | null) => (v ? (accountOptions.find((a) => a.id === v)?.name ?? v) : "Which account did this come in on?")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {accountOptions.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="checkIn">Check-in</Label>
          <Input id="checkIn" type="date" {...register("checkIn")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="checkOut">Check-out</Label>
          <Input id="checkOut" type="date" {...register("checkOut")} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor="adultsCount">Adults</Label>
          <Input id="adultsCount" type="number" min={0} {...register("adultsCount")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="childrenCount">Children</Label>
          <Input id="childrenCount" type="number" min={0} {...register("childrenCount")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="budgetPerNightRupees">Budget / night (₹)</Label>
          <Input id="budgetPerNightRupees" type="number" min={0} {...register("budgetPerNightRupees")} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="preferredLocation">Preferred location</Label>
          <Input id="preferredLocation" placeholder="e.g. North Goa" {...register("preferredLocation")} />
        </div>
        <div className="grid gap-1.5">
          <Label>Property type</Label>
          <Select
            value={watch("propertyType")}
            onValueChange={(v) => setValue("propertyType", (v ?? undefined) as FormValues["propertyType"])}
          >
            <SelectTrigger>
              <SelectValue placeholder="Any">
                {(v: (typeof PROPERTY_TYPES)[number] | null) => (v ? v[0].toUpperCase() + v.slice(1) : "Any")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {PROPERTY_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {t[0].toUpperCase() + t.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor="bedrooms">Bedrooms</Label>
          <Input id="bedrooms" type="number" min={0} {...register("bedrooms")} />
        </div>
        <label className="mt-6 flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 rounded border-border" {...register("privatePoolRequired")} />
          Private pool required
        </label>
        <label className="mt-6 flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 rounded border-border" {...register("petFriendly")} />
          Pet-friendly
        </label>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="specialRequirements">Special requirements</Label>
        <Textarea id="specialRequirements" rows={2} {...register("specialRequirements")} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label>Assigned staff</Label>
          <Select value={watch("assignedStaffId")} onValueChange={(v) => setValue("assignedStaffId", v ?? undefined)}>
            <SelectTrigger>
              <SelectValue placeholder="Unassigned">
                {(v: string | null) => (v ? (staff.find((s) => s.id === v)?.name ?? v) : "Unassigned")}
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
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="internalNotes">Internal notes</Label>
        <Textarea id="internalNotes" rows={2} {...register("internalNotes")} />
      </div>

      <div className="flex justify-end gap-2">
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : "Save enquiry"}
        </Button>
      </div>
    </form>
  );
}
