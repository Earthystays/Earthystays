"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createCampaignSchema } from "@/lib/queries/validation";
import { SEGMENT_DEFINITIONS } from "@/lib/queries/segment-definitions";
import { createCampaignAction } from "../actions";

type AccountOption = { id: string; name: string; kind: "whatsapp" | "instagram" };

type FormValues = {
  name: string;
  objective?: string;
  channel: "whatsapp" | "instagram";
  sendingAccountId?: string;
  audienceSegmentKey: string;
  customLocation?: string;
  customMinBudget?: string;
  customMaxBudget?: string;
  message: string;
  imageUrl?: string;
  ctaText?: string;
  ctaUrl?: string;
  scheduledDate?: string;
  internalNotes?: string;
};

export function NewCampaignForm({ accounts }: { accounts: AccountOption[] }) {
  const router = useRouter();
  const [submitting, startSubmit] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, watch, setValue } = useForm<FormValues>({
    defaultValues: { channel: "whatsapp", audienceSegmentKey: "all_opted_in" },
  });

  const channel = watch("channel");
  const segmentKey = watch("audienceSegmentKey");
  const accountOptions = accounts.filter((a) => a.kind === channel);

  function onSubmit(values: FormValues) {
    setFormError(null);
    const parsed = createCampaignSchema.safeParse({
      name: values.name,
      objective: values.objective,
      channel: values.channel,
      sendingAccountId: values.sendingAccountId,
      audienceSegmentKey: values.audienceSegmentKey,
      customFilterJson:
        values.audienceSegmentKey === "custom"
          ? {
              location: values.customLocation,
              minBudgetRupees: values.customMinBudget,
              maxBudgetRupees: values.customMaxBudget,
            }
          : undefined,
      message: values.message,
      imageUrl: values.imageUrl,
      ctaText: values.ctaText,
      ctaUrl: values.ctaUrl,
      scheduledDate: values.scheduledDate,
      internalNotes: values.internalNotes,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Check the form for errors");
      return;
    }
    startSubmit(async () => {
      const res = await createCampaignAction(parsed.data);
      if (!res.ok) {
        toast.error(res.error ?? "Could not create campaign");
        return;
      }
      toast.success("Campaign created as a draft");
      router.push(`/admin/broadcasts/${res.campaignId}`);
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4">
      {formError && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{formError}</p>
      )}

      <div className="grid gap-1.5">
        <Label htmlFor="name">Campaign name</Label>
        <Input id="name" {...register("name", { required: true })} />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="objective">Objective (optional)</Label>
        <Input id="objective" placeholder="e.g. Drive new bookings" {...register("objective")} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label>Channel</Label>
          <Select value={channel} onValueChange={(v) => v && setValue("channel", v as "whatsapp" | "instagram")}>
            <SelectTrigger>
              <SelectValue>{(v: "whatsapp" | "instagram") => (v === "whatsapp" ? "WhatsApp" : "Instagram")}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="whatsapp">WhatsApp</SelectItem>
              <SelectItem value="instagram">Instagram</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label>Sending account</Label>
          <Select value={watch("sendingAccountId")} onValueChange={(v) => setValue("sendingAccountId", v ?? undefined)}>
            <SelectTrigger>
              <SelectValue placeholder="Choose an account">
                {(v: string | null) => (v ? (accountOptions.find((a) => a.id === v)?.name ?? v) : "Choose an account")}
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
      </div>

      <div className="grid gap-1.5">
        <Label>Audience segment</Label>
        <Select
          value={segmentKey}
          onValueChange={(v) => v && setValue("audienceSegmentKey", v)}
        >
          <SelectTrigger>
            <SelectValue>
              {(v: string) => (v === "custom" ? "Custom filter" : SEGMENT_DEFINITIONS.find((s) => s.key === v)?.label ?? v)}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {SEGMENT_DEFINITIONS.map((s) => (
              <SelectItem key={s.key} value={s.key}>
                {s.label}
              </SelectItem>
            ))}
            <SelectItem value="custom">Custom filter</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {segmentKey === "custom" && (
        <div className="grid gap-3 rounded-lg border border-[hsl(38_18%_90%)] bg-[hsl(38_30%_97%)] p-3 sm:grid-cols-3">
          <Input placeholder="Location contains…" {...register("customLocation")} />
          <Input placeholder="Min budget (₹/night)" type="number" {...register("customMinBudget")} />
          <Input placeholder="Max budget (₹/night)" type="number" {...register("customMaxBudget")} />
        </div>
      )}

      <div className="grid gap-1.5">
        <Label htmlFor="message">Message</Label>
        <Textarea id="message" rows={4} {...register("message", { required: true })} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="imageUrl">Image URL (optional)</Label>
          <Input id="imageUrl" {...register("imageUrl")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="scheduledDate">Scheduled date (planning only)</Label>
          <Input id="scheduledDate" type="date" {...register("scheduledDate")} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="ctaText">CTA text (optional)</Label>
          <Input id="ctaText" placeholder="e.g. Book now" {...register("ctaText")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ctaUrl">CTA URL (optional)</Label>
          <Input id="ctaUrl" {...register("ctaUrl")} />
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="internalNotes">Internal notes</Label>
        <Textarea id="internalNotes" rows={2} {...register("internalNotes")} />
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : "Save as draft"}
        </Button>
      </div>
    </form>
  );
}
