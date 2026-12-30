"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { DayPicker, type DateRange } from "react-day-picker";
import "react-day-picker/style.css";
import { ArrowLeft, Copy, Paperclip, ExternalLink, FileText, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { LeadRow, LeadActivityRow, LeadFollowUpRow, AiDraftRow, SavedReplyRow } from "@/db/schema";
import { LeadStatusControl } from "../status-control";
import { LeadAssignControl, type StaffOption } from "../assign-control";
import { CHANNEL_LABEL, type LeadChannel } from "../lead-meta";
import { TIMELINE_ENTRY_TYPES, TIMELINE_ENTRY_LABEL, AI_DRAFT_STATUSES, PROPERTY_TYPES } from "@/lib/queries/validation";
import type { PropertyMatch } from "@/lib/queries/property-matching";
import { buildAvailabilityShareMessage } from "@/lib/queries/property-sharing-message";
import { buildPrompt, PROMPT_TEMPLATE_LABEL, type AiPromptTemplate } from "@/lib/queries/ai-prompt";
import { renderReplyTemplate, QUICK_REPLY_CATEGORY_LABEL } from "@/lib/queries/quick-reply-render";
// Type-only — elided at compile time, so none of availability-desk.ts's
// server-only HTTP/secret-handling code reaches this client component.
import type { AvailabilitySearchResult } from "@/lib/data/availability-desk";
import {
  addTimelineEntryAction,
  createFollowUpAction,
  completeFollowUpAction,
  rescheduleFollowUpAction,
  shareAvailabilitySelectionAction,
  createAiDraftAction,
  updateAiDraftStatusAction,
  markAiDraftSentAction,
  updateLeadCriteriaAction,
} from "./actions";

type AccountOption = { id: string; name: string; kind: "whatsapp" | "instagram" };

/** A Desk property matched to its real site listing — the guest-facing name
 *  and brochure come from here, never from the Desk's own (internal/host-
 *  facing) property.name. */
type SiteListingInfo = {
  slug: string;
  name: string;
  brochureUrl?: string;
  checkInTime?: string;
  checkOutTime?: string;
};

const DATE_LONG = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });
const DATE_TIME = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const ENTRY_TONE: Record<string, string> = {
  created: "bg-[hsl(38_18%_92%)] text-[#8A8072]",
  status_changed: "bg-[hsl(38_18%_92%)] text-[#8A8072]",
  assigned: "bg-[hsl(38_18%_92%)] text-[#8A8072]",
  note: "bg-[#F0E6D4] text-[#8E6B45]",
  incoming_message: "bg-[#D8E9DD] text-[#3E6B4C]",
  outgoing_message: "bg-[#EDE5F7] text-[#6B5091]",
  property_shared: "bg-[#F5E3CC] text-[#B36B1E]",
  price_shared: "bg-[#F5E3CC] text-[#B36B1E]",
  follow_up_logged: "bg-[#F9DAC8] text-[#D9855A]",
};

/** Shared by the conversation composer's "Insert quick reply" and the
 *  property-sharing preview's "Opening note" — same placeholders, same
 *  source of truth (first selected/matched property), one place to keep
 *  them in sync. */
function renderQuickReplyBody(reply: SavedReplyRow, lead: LeadRow, firstMatch?: PropertyMatch): string {
  const price = firstMatch
    ? firstMatch.liveVerified && firstMatch.liveNightlyPrice != null
      ? `₹${Math.round(firstMatch.liveNightlyPrice).toLocaleString("en-IN")}/night`
      : `from ₹${Math.round(firstMatch.listPricePerNight).toLocaleString("en-IN")}/night`
    : undefined;
  return renderReplyTemplate(reply.body, {
    guestName: lead.guestName,
    checkIn: lead.checkIn,
    checkOut: lead.checkOut,
    numberOfGuests: (lead.adultsCount ?? 0) + (lead.childrenCount ?? 0) || undefined,
    propertyName: firstMatch?.name,
    price,
  });
}

function entryLabel(a: LeadActivityRow): string {
  switch (a.type) {
    case "created":
      return "Enquiry created";
    case "status_changed":
      return `Status: ${a.fromStatus ?? "—"} → ${a.toStatus}`;
    case "assigned":
      return "Assignment changed";
    default:
      return TIMELINE_ENTRY_LABEL[a.type as keyof typeof TIMELINE_ENTRY_LABEL] ?? a.type;
  }
}

export function LeadDetailView({
  lead,
  timeline,
  followUps,
  staff,
  accounts,
  matches: initialMatches,
  aiDrafts,
  savedReplies,
  availabilityConfigured,
  availabilityPropertyTypes,
  availabilityLocations,
  websiteInfoById,
}: {
  lead: LeadRow;
  timeline: LeadActivityRow[];
  followUps: LeadFollowUpRow[];
  staff: StaffOption[];
  accounts: AccountOption[];
  matches: PropertyMatch[];
  aiDrafts: AiDraftRow[];
  savedReplies: SavedReplyRow[];
  availabilityConfigured: boolean;
  availabilityPropertyTypes: string[];
  availabilityLocations: string[];
  websiteInfoById: Record<number, SiteListingInfo>;
}) {
  const staffById = new Map(staff.map((s) => [s.id, s]));
  const openFollowUps = followUps.filter((f) => !f.isCompleted);
  const completedFollowUps = followUps.filter((f) => f.isCompleted);

  // TimelineCard's quick-reply placeholder-fill and AiAssistantCard's
  // property context used to read a shared "selected" set owned by the old
  // site-villa Matching Properties card. That card was rebuilt onto the
  // Desk-wide Availability search (AvailabilitySearchCard below), which
  // tracks its own selection scoped to AvailabilitySearchResult, not these
  // PropertyMatch site-villa slugs — so there's no longer a cross-card
  // "selected property" to share, deliberately (not a bug). The two
  // consumers fall back to their original no-selection behavior: Timeline
  // just never gets a property to fill `{property_name}`/`{price}` with,
  // and AI Assistant sees the site's list-price candidates.
  const selectedMatches: PropertyMatch[] = [];

  return (
    <div>
      <Link
        href="/admin/queries"
        className="inline-flex items-center gap-1.5 text-xs text-[#8A8072] hover:text-[#4A4235]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Queries
      </Link>

      <header className="mt-3 flex flex-wrap items-start justify-between gap-4">
        {/* min-w-0 lets the title wrap/shrink instead of forcing this
            flex-wrap row (and everything below it) wider than the viewport
            on narrow screens — a pre-existing gap exposed by long guest
            names, unrelated to the rest of this redesign. */}
        <div className="min-w-0">
          <h1 className="admin-page-title break-words">{lead.guestName}</h1>
          <p className="admin-subtitle mt-1">
            {lead.leadNumber} <span className="text-[#C4BCAD]">·</span> {lead.phone}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LeadAssignControl leadId={lead.id} staff={staff} initialStaffId={lead.assignedStaffId} />
          <LeadStatusControl id={lead.id} initialStatus={lead.status} />
        </div>
      </header>

      {/* Primary workspace — Guest Details full-width on top, then the
          Desk-wide Availability search (search bar → results → Share with
          Guest, all one column) below it — matches /admin/availability's
          own search exactly, per direct request, with the share step added
          underneath since that page has no lead to share with. */}
      <div className="mt-6 overflow-hidden rounded-2xl border border-[hsl(38_18%_88%)] bg-white">
        <div className="border-b border-[hsl(38_18%_90%)]">
          <GuestDetailsCard lead={lead} accounts={accounts} />
        </div>
        <AvailabilitySearchCard
          leadId={lead.id}
          lead={lead}
          configured={availabilityConfigured}
          propertyTypes={availabilityPropertyTypes}
          locations={availabilityLocations}
          websiteInfoById={websiteInfoById}
          savedReplies={savedReplies}
        />
      </div>

      {/* Secondary workspace — Follow-ups, Activity & Notes, AI Assistant.
          Used less constantly than the primary loop above, so tucked behind
          a tab switcher rather than always occupying scroll space. */}
      <SecondaryWorkspaceTabs
        followUps={
          <FollowUpsCard
            leadId={lead.id}
            open={openFollowUps}
            completed={completedFollowUps}
            staff={staff}
            staffById={staffById}
            defaultStaffId={lead.assignedStaffId}
          />
        }
        activity={
          <TimelineCard
            leadId={lead.id}
            timeline={timeline}
            staffById={staffById}
            staff={staff}
            savedReplies={savedReplies}
            lead={lead}
            selectedMatches={selectedMatches}
          />
        }
        aiAssistant={
          <AiAssistantCard
            leadId={lead.id}
            lead={lead}
            matches={initialMatches}
            drafts={aiDrafts}
          />
        }
      />
    </div>
  );
}

function SecondaryWorkspaceTabs({
  followUps,
  activity,
  aiAssistant,
}: {
  followUps: React.ReactNode;
  activity: React.ReactNode;
  aiAssistant: React.ReactNode;
}) {
  const [tab, setTab] = useState<"followups" | "activity" | "ai">("followups");
  return (
    <div className="mt-8">
      <div className="flex flex-wrap gap-2">
        <TabPill label="Follow-ups" active={tab === "followups"} onClick={() => setTab("followups")} />
        <TabPill label="Activity & Notes" active={tab === "activity"} onClick={() => setTab("activity")} />
        <TabPill label="AI Assistant" active={tab === "ai"} onClick={() => setTab("ai")} />
      </div>
      <div className="mt-4">
        {tab === "followups" && followUps}
        {tab === "activity" && activity}
        {tab === "ai" && aiAssistant}
      </div>
    </div>
  );
}

function TabPill({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center rounded-full px-3.5 py-2 text-xs transition-colors ${
        active ? "bg-[#2A2A2A] text-white" : "border border-[hsl(38_18%_88%)] bg-white text-[#4A4235] hover:bg-[hsl(38_30%_93%)]"
      }`}
    >
      {label}
    </button>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 text-xs">
      <dt className="shrink-0 text-[#8A8072]">{label}</dt>
      <dd className="min-w-0 flex-1 text-right text-[#2A2A2A]">{value}</dd>
    </div>
  );
}

function GuestDetailsCard({ lead, accounts }: { lead: LeadRow; accounts: AccountOption[] }) {
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();

  // Lets the "no stay dates" nudge in Matching Properties jump straight into
  // edit mode here, instead of just scrolling up and leaving staff to find
  // the pencil icon themselves.
  useEffect(() => {
    function openEdit() {
      setEditing(true);
    }
    window.addEventListener("earthy:open-guest-details-edit", openEdit);
    return () => window.removeEventListener("earthy:open-guest-details-edit", openEdit);
  }, []);
  const account = lead.communicationAccountId
    ? accounts.find((a) => a.id === lead.communicationAccountId)
    : undefined;
  const nights =
    lead.checkIn && lead.checkOut
      ? Math.max(0, Math.round((new Date(lead.checkOut).getTime() - new Date(lead.checkIn).getTime()) / 86400000))
      : 0;

  const [checkIn, setCheckIn] = useState(lead.checkIn ?? "");
  const [checkOut, setCheckOut] = useState(lead.checkOut ?? "");
  const [location, setLocation] = useState(lead.preferredLocation ?? "");
  const [propertyType, setPropertyType] = useState<string | undefined>(lead.propertyType ?? undefined);
  const [budget, setBudget] = useState(lead.budgetPerNightPaise != null ? String(Math.round(lead.budgetPerNightPaise / 100)) : "");
  const [bedrooms, setBedrooms] = useState(lead.bedrooms != null ? String(lead.bedrooms) : "");
  const [pool, setPool] = useState(lead.privatePoolRequired);
  const [pet, setPet] = useState(lead.petFriendly);
  const [adults, setAdults] = useState(lead.adultsCount != null ? String(lead.adultsCount) : "");
  const [children, setChildren] = useState(lead.childrenCount != null ? String(lead.childrenCount) : "");

  function cancel() {
    setCheckIn(lead.checkIn ?? "");
    setCheckOut(lead.checkOut ?? "");
    setLocation(lead.preferredLocation ?? "");
    setPropertyType(lead.propertyType ?? undefined);
    setBudget(lead.budgetPerNightPaise != null ? String(Math.round(lead.budgetPerNightPaise / 100)) : "");
    setBedrooms(lead.bedrooms != null ? String(lead.bedrooms) : "");
    setPool(lead.privatePoolRequired);
    setPet(lead.petFriendly);
    setAdults(lead.adultsCount != null ? String(lead.adultsCount) : "");
    setChildren(lead.childrenCount != null ? String(lead.childrenCount) : "");
    setEditing(false);
  }

  function save() {
    if (checkIn && checkOut && checkOut <= checkIn) {
      toast.error("Check-out must be after check-in");
      return;
    }
    start(async () => {
      const res = await updateLeadCriteriaAction({
        id: lead.id,
        checkIn: checkIn || undefined,
        checkOut: checkOut || undefined,
        preferredLocation: location || undefined,
        propertyType: propertyType || undefined,
        budgetPerNightRupees: budget ? Number(budget) : undefined,
        bedrooms: bedrooms ? Number(bedrooms) : undefined,
        privatePoolRequired: pool,
        petFriendly: pet,
        adultsCount: adults ? Number(adults) : undefined,
        childrenCount: children ? Number(children) : undefined,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Could not update requirements");
        return;
      }
      toast.success("Requirements updated — matches refreshed");
      setEditing(false);
    });
  }

  return (
    <section id="guest-details-card" className="min-w-0 p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-base">Guest Details</h2>
        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label="Edit requirements"
            className="rounded p-1 text-[#8A8072] hover:bg-[hsl(38_30%_95%)] hover:text-[#4A4235]"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <dl className="mt-3 space-y-2">
        <Row
          label="Contact"
          value={`${lead.email || "No email"} · ${CHANNEL_LABEL[lead.channel as LeadChannel]}${account ? ` · ${account.name}` : ""}`}
        />
        <Row
          label="Stay"
          value={
            lead.checkIn && lead.checkOut
              ? `${DATE_LONG.format(new Date(lead.checkIn))} – ${DATE_LONG.format(new Date(lead.checkOut))} (${nights}n)`
              : "Flexible"
          }
        />
        {lead.specialRequirements && <Row label="Notes" value={lead.specialRequirements} />}
        {lead.internalNotes && <Row label="Internal note" value={lead.internalNotes} />}
      </dl>

      {!editing ? (
        <dl className="mt-2 space-y-2">
          <Row
            label="Guests"
            value={[lead.adultsCount ? `${lead.adultsCount} adults` : null, lead.childrenCount ? `${lead.childrenCount} children` : null]
              .filter(Boolean)
              .join(", ") || "—"}
          />
          <Row
            label="Budget"
            value={lead.budgetPerNightPaise != null ? `₹${Math.round(lead.budgetPerNightPaise / 100).toLocaleString("en-IN")}/night` : "—"}
          />
          <Row label="Location" value={lead.preferredLocation || "—"} />
          <Row
            label="Requirements"
            value={
              [lead.propertyType, lead.bedrooms ? `${lead.bedrooms}BHK` : null, lead.privatePoolRequired ? "Pool" : null, lead.petFriendly ? "Pet-friendly" : null]
                .filter(Boolean)
                .join(" · ") || "—"
            }
          />
        </dl>
      ) : (
        <div className="mt-3 grid gap-2 rounded-lg border border-[hsl(38_18%_90%)] bg-[hsl(38_30%_97%)] p-3">
          <p className="text-[11px] text-[#8A8072]">
            Editing these refreshes the matching-properties list once saved. Set stay dates to check live availability.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1 text-[10px] text-[#8A8072]">
              Check-in
              <Input value={checkIn} onChange={(e) => setCheckIn(e.target.value)} type="date" className="h-8 bg-white text-xs" />
            </label>
            <label className="grid gap-1 text-[10px] text-[#8A8072]">
              Check-out
              <Input value={checkOut} onChange={(e) => setCheckOut(e.target.value)} type="date" className="h-8 bg-white text-xs" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input value={adults} onChange={(e) => setAdults(e.target.value)} type="number" min={0} placeholder="Adults" className="h-8 bg-white text-xs" />
            <Input value={children} onChange={(e) => setChildren(e.target.value)} type="number" min={0} placeholder="Children" className="h-8 bg-white text-xs" />
          </div>
          <Input value={budget} onChange={(e) => setBudget(e.target.value)} type="number" min={0} placeholder="Budget / night (₹)" className="h-8 bg-white text-xs" />
          <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Preferred location" className="h-8 bg-white text-xs" />
          <div className="grid grid-cols-2 gap-2">
            <Select value={propertyType} onValueChange={(v) => setPropertyType(v ?? undefined)}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Property type">{(v: string | null) => (v ? v[0].toUpperCase() + v.slice(1) : "Property type")}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {PROPERTY_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t[0].toUpperCase() + t.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} type="number" min={0} placeholder="Bedrooms" className="h-8 bg-white text-xs" />
          </div>
          <div className="flex items-center gap-4 text-xs">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={pool} onChange={(e) => setPool(e.target.checked)} className="h-3.5 w-3.5 rounded border-border" />
              Private pool required
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={pet} onChange={(e) => setPet(e.target.checked)} className="h-3.5 w-3.5 rounded border-border" />
              Pet-friendly
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="outline" onClick={cancel} disabled={pending}>
              Cancel
            </Button>
            <Button type="button" size="sm" onClick={save} disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function TimelineCard({
  leadId,
  timeline,
  staffById,
  staff,
  savedReplies,
  lead,
  selectedMatches,
}: {
  leadId: string;
  timeline: LeadActivityRow[];
  staffById: Map<string, StaffOption>;
  staff: StaffOption[];
  savedReplies: SavedReplyRow[];
  lead: LeadRow;
  selectedMatches: PropertyMatch[];
}) {
  const [pending, start] = useTransition();
  const [type, setType] = useState<(typeof TIMELINE_ENTRY_TYPES)[number]>("outgoing_message");
  const [channel, setChannel] = useState<string | undefined>(undefined);
  const [staffId, setStaffId] = useState<string | undefined>(undefined);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const attachmentRef = useRef<HTMLInputElement>(null);

  function insertQuickReply(replyId: string) {
    const reply = savedReplies.find((r) => r.id === replyId);
    if (!reply || !bodyRef.current) return;
    bodyRef.current.value = renderQuickReplyBody(reply, lead, selectedMatches[0]);
  }

  function submit() {
    const body = bodyRef.current?.value.trim();
    start(async () => {
      const res = await addTimelineEntryAction({
        leadId,
        type,
        body: body || undefined,
        channel,
        staffId,
        attachmentUrl: attachmentRef.current?.value.trim() || undefined,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Could not save entry");
        return;
      }
      toast.success("Entry logged");
      if (bodyRef.current) bodyRef.current.value = "";
      if (attachmentRef.current) attachmentRef.current.value = "";
    });
  }

  function copy(text: string) {
    navigator.clipboard.writeText(text).then(
      () => toast.success("Copied"),
      () => toast.error("Could not copy"),
    );
  }

  return (
    <section className="rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-5">
      <h2 className="font-display text-base">Conversation &amp; Activity</h2>
      <p className="mt-1 text-[11px] text-[#8A8072]">
        Manually logged — nothing here is sent automatically, and nothing claims real delivery.
      </p>

      <ul className="mt-4 space-y-3">
        {timeline.length === 0 && <li className="text-xs text-[#8A8072]">No activity yet.</li>}
        {timeline.map((a) => (
          <li key={a.id} className="flex items-start gap-2.5 border-b border-[hsl(38_18%_94%)] pb-3 last:border-0">
            <span className={`mt-0.5 inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${ENTRY_TONE[a.type] ?? "bg-[hsl(38_18%_92%)] text-[#8A8072]"}`}>
              {entryLabel(a)}
            </span>
            <div className="min-w-0 flex-1">
              {a.note && <p className="whitespace-pre-wrap text-xs text-[#2A2A2A]">{a.note}</p>}
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#8A8072]">
                {DATE_TIME.format(new Date(a.createdAt))}
                {a.staffId && staffById.get(a.staffId) && <span>· {staffById.get(a.staffId)!.name}</span>}
                {a.channel && <span>· {CHANNEL_LABEL[a.channel as LeadChannel]}</span>}
                {a.attachmentUrl && (
                  <a href={a.attachmentUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-[#6B5091] hover:underline">
                    <Paperclip className="h-3 w-3" /> attachment
                  </a>
                )}
              </p>
            </div>
            {a.note && (a.type === "incoming_message" || a.type === "outgoing_message") && (
              <button
                type="button"
                onClick={() => copy(a.note!)}
                aria-label="Copy message"
                className="shrink-0 rounded p-1 text-[#8A8072] hover:bg-[hsl(38_30%_95%)] hover:text-[#4A4235]"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-5 grid gap-2 rounded-lg border border-[hsl(38_18%_90%)] bg-[hsl(38_30%_97%)] p-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <Select value={type} onValueChange={(v) => v && setType(v as (typeof TIMELINE_ENTRY_TYPES)[number])}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue>{(v: (typeof TIMELINE_ENTRY_TYPES)[number]) => TIMELINE_ENTRY_LABEL[v]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {TIMELINE_ENTRY_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {TIMELINE_ENTRY_LABEL[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={channel} onValueChange={(v) => setChannel(v ?? undefined)}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Channel (optional)">
                {(v: LeadChannel | null) => (v ? CHANNEL_LABEL[v] : "Channel (optional)")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(CHANNEL_LABEL) as LeadChannel[]).map((c) => (
                <SelectItem key={c} value={c}>
                  {CHANNEL_LABEL[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={staffId} onValueChange={(v) => setStaffId(v ?? undefined)}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Logged by (optional)">
                {(v: string | null) => (v ? (staff.find((s) => s.id === v)?.name ?? v) : "Logged by (optional)")}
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
        {savedReplies.length > 0 && (
          <Select value="" onValueChange={(v) => v && insertQuickReply(v)}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Insert quick reply…" />
            </SelectTrigger>
            <SelectContent>
              {savedReplies.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {QUICK_REPLY_CATEGORY_LABEL[r.category]} — {r.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Textarea ref={bodyRef} rows={2} placeholder="What was said or done…" className="bg-white text-xs" />
        <div className="flex items-center gap-2">
          <Input ref={attachmentRef} placeholder="Attachment link (optional)" className="h-8 flex-1 bg-white text-xs" />
          <Button type="button" size="sm" onClick={submit} disabled={pending}>
            {pending ? "Saving…" : "Add entry"}
          </Button>
        </div>
      </div>
    </section>
  );
}

function FollowUpsCard({
  leadId,
  open,
  completed,
  staff,
  staffById,
  defaultStaffId,
}: {
  leadId: string;
  open: LeadFollowUpRow[];
  completed: LeadFollowUpRow[];
  staff: StaffOption[];
  staffById: Map<string, StaffOption>;
  defaultStaffId: string | null;
}) {
  const [pending, start] = useTransition();
  const dateRef = useRef<HTMLInputElement>(null);
  const noteRef = useRef<HTMLInputElement>(null);
  const [staffId, setStaffId] = useState<string | undefined>(defaultStaffId ?? undefined);

  // Same class of bug as LeadDetailView's `selected` (Phase 2A): this
  // component is never remounted, so the useState initializer above only
  // ever reflects the lead's assignedStaffId at first mount. If the lead
  // gets reassigned afterward (same page, no reload), this dropdown kept
  // silently defaulting to whoever the OLD assignee was. Re-synced during
  // render, but only when staff hasn't manually picked something else —
  // a follow-up can legitimately be routed to someone other than the
  // lead's current owner, and a manual choice must never be clobbered.
  const [prevDefaultStaffId, setPrevDefaultStaffId] = useState(defaultStaffId);
  if (defaultStaffId !== prevDefaultStaffId) {
    const wasFollowingDefault = staffId === (prevDefaultStaffId ?? undefined);
    setPrevDefaultStaffId(defaultStaffId);
    if (wasFollowingDefault) setStaffId(defaultStaffId ?? undefined);
  }

  function add() {
    const dueAt = dateRef.current?.value;
    if (!dueAt) {
      toast.error("Choose a date");
      return;
    }
    start(async () => {
      const res = await createFollowUpAction({
        leadId,
        dueAt,
        note: noteRef.current?.value.trim() || undefined,
        assignedStaffId: staffId,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Could not schedule");
        return;
      }
      toast.success("Follow-up scheduled");
      if (dateRef.current) dateRef.current.value = "";
      if (noteRef.current) noteRef.current.value = "";
    });
  }

  function complete(id: string) {
    start(async () => {
      const res = await completeFollowUpAction(id, leadId);
      if (!res.ok) toast.error(res.error ?? "Could not complete");
      else toast.success("Marked complete");
    });
  }

  function reschedule(id: string) {
    const next = window.prompt("New follow-up date (YYYY-MM-DD)");
    if (!next) return;
    start(async () => {
      const res = await rescheduleFollowUpAction({ id, dueAt: next }, leadId);
      if (!res.ok) toast.error(res.error ?? "Could not reschedule");
      else toast.success("Rescheduled");
    });
  }

  return (
    <section className="rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-5">
      <h2 className="font-display text-base">Follow-ups</h2>

      <ul className="mt-3 space-y-2">
        {open.length === 0 && <li className="text-xs text-[#8A8072]">Nothing scheduled.</li>}
        {open.map((f) => (
          <li key={f.id} className="flex items-start justify-between gap-2 rounded-lg border border-[hsl(38_18%_90%)] px-3 py-2">
            <div className="min-w-0">
              <p className="admin-numeric text-xs font-medium text-[#2A2A2A]">{DATE_LONG.format(new Date(f.dueAt))}</p>
              {f.note && <p className="mt-0.5 text-[11px] text-[#8A8072]">{f.note}</p>}
              {f.assignedStaffId && staffById.get(f.assignedStaffId) && (
                <p className="mt-0.5 text-[10px] text-[#A79E8E]">{staffById.get(f.assignedStaffId)!.name}</p>
              )}
            </div>
            <div className="flex shrink-0 gap-1">
              <button
                type="button"
                onClick={() => complete(f.id)}
                disabled={pending}
                className="rounded-full bg-[#D8E9DD] px-2 py-1 text-[10px] font-medium text-[#3E6B4C] hover:opacity-80"
              >
                Complete
              </button>
              <button
                type="button"
                onClick={() => reschedule(f.id)}
                disabled={pending}
                className="rounded-full bg-[hsl(38_30%_93%)] px-2 py-1 text-[10px] font-medium text-[#4A4235] hover:opacity-80"
              >
                Reschedule
              </button>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-4 grid gap-2 rounded-lg border border-[hsl(38_18%_90%)] bg-[hsl(38_30%_97%)] p-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <Input ref={dateRef} type="date" className="h-8 bg-white text-xs" />
          <Select value={staffId} onValueChange={(v) => setStaffId(v ?? undefined)}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Assign to">
                {(v: string) => staff.find((s) => s.id === v)?.name ?? "Assign to"}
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
        <Input ref={noteRef} placeholder="Note (optional)" className="h-8 bg-white text-xs" />
        <Button type="button" size="sm" onClick={add} disabled={pending}>
          {pending ? "Saving…" : "Schedule follow-up"}
        </Button>
      </div>

      {completed.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-[11px] text-[#8A8072]">{completed.length} completed</summary>
          <ul className="mt-2 space-y-1">
            {completed.map((f) => (
              <li key={f.id} className="text-[11px] text-[#A79E8E] line-through">
                {DATE_LONG.format(new Date(f.dueAt))} {f.note ? `— ${f.note}` : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

// Date-range-picker helpers — same approach as the portfolio-wide Availability
// & Pricing search (src/app/admin/(dashboard)/availability/availability-search.tsx),
// reused here so a staff member picks dates off a calendar instead of typing
// digits into two plain inputs, which is how a wrong month slips in.
function dateToISO(d: Date): string {
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}
function isoToDate(s: string): Date | undefined {
  if (!s) return undefined;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function formatDateDisplay(s: string): string {
  const d = isoToDate(s);
  if (!d) return "";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

const AVAILABILITY_STATUS_LABEL: Record<AvailabilitySearchResult["status"], string> = {
  available: "Available",
  unavailable: "Unavailable",
  unknown: "Needs manual check",
};

function AvailabilitySearchCard({
  leadId,
  lead,
  configured,
  propertyTypes,
  locations,
  websiteInfoById,
  savedReplies,
}: {
  leadId: string;
  lead: LeadRow;
  configured: boolean;
  propertyTypes: string[];
  locations: string[];
  websiteInfoById: Record<number, SiteListingInfo>;
  savedReplies: SavedReplyRow[];
}) {
  // Search bar — deliberately mirrors /admin/availability's own search bar
  // exactly (same fields, same BHK/location taxonomy pulled from the Desk
  // itself, same required-property-type gate) rather than the site's own
  // villa/apartment/hotel/hostel enum, per direct request: staff want this
  // to search the same way, and see the same results, as that page.
  const [checkIn, setCheckIn] = useState(lead.checkIn ?? "");
  const [checkOut, setCheckOut] = useState(lead.checkOut ?? "");
  const [datesOpen, setDatesOpen] = useState(false);
  const [adults, setAdults] = useState(lead.adultsCount ?? 2);
  const [children, setChildren] = useState(lead.childrenCount ?? 0);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [locationMenuOpen, setLocationMenuOpen] = useState(false);

  const dateRange: DateRange = { from: isoToDate(checkIn), to: isoToDate(checkOut) };
  const nights = (() => {
    const diff = (new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 86400000;
    return Number.isFinite(diff) && diff > 0 ? diff : 0;
  })();

  function toggleType(type: string) {
    setSelectedTypes((prev) => (prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]));
  }
  function toggleLocation(loc: string) {
    setSelectedLocations((prev) => (prev.includes(loc) ? prev.filter((l) => l !== loc) : [...prev, loc]));
  }

  const [results, setResults] = useState<AvailabilitySearchResult[] | null>(null);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState("");

  // Only one property ever goes to a guest at a time — staff asked for this
  // directly (a guest was getting confused seeing several options at once).
  // Radio-style: picking a different one replaces the selection; picking the
  // same one again clears it.
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [priceOverride, setPriceOverride] = useState("");

  function selectProperty(id: number) {
    setSelectedId((prev) => (prev === id ? null : id));
    setPriceOverride("");
  }

  async function handleSearch() {
    if (nights === 0 || selectedTypes.length === 0) return;
    setLoading(true);
    setSearchError("");
    try {
      const res = await fetch("/api/admin/availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkIn, checkOut, adults, children, propertyTypes: selectedTypes, locations: selectedLocations }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed");
      setResults(data.results);
      setSearched(true);
      // A fresh search always starts from a clean selection — carrying over
      // a selection across genuinely different search criteria is exactly
      // what silently broke "Open in WhatsApp" before (reported
      // 2026-12-30), so this just never lets that state exist.
      setSelectedId(null);
      setPriceOverride("");
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  const selectedResult = (results ?? []).find((r) => r.property.id === selectedId) ?? null;
  const selectedSiteInfo = selectedResult ? websiteInfoById[selectedResult.property.id] : undefined;

  const [quickReplyId, setQuickReplyId] = useState<string | undefined>(undefined);
  const quickReply = savedReplies.find((r) => r.id === quickReplyId);
  const customNote = quickReply ? renderQuickReplyBody(quickReply, lead, undefined) : undefined;

  const overrideNightly = priceOverride.trim() && Number.isFinite(Number(priceOverride)) && Number(priceOverride) >= 0
    ? Number(priceOverride)
    : undefined;
  const computedMessage =
    selectedResult && selectedSiteInfo
      ? buildAvailabilityShareMessage(
          lead,
          [{
            result: selectedResult,
            websiteUrl: `/villas/${selectedSiteInfo.slug}`,
            displayName: selectedSiteInfo.name,
            brochureUrl: selectedSiteInfo.brochureUrl,
            checkInTime: selectedSiteInfo.checkInTime,
            checkOutTime: selectedSiteInfo.checkOutTime,
          }],
          { customNote, priceOverrides: overrideNightly != null ? { [String(selectedResult.property.id)]: overrideNightly } : undefined },
        )
      : "";

  // Same "don't clobber a staff edit" pattern used throughout this page.
  const [prevComputed, setPrevComputed] = useState(computedMessage);
  const [messageText, setMessageText] = useState(computedMessage);
  const [dirty, setDirty] = useState(false);
  if (computedMessage !== prevComputed) {
    setPrevComputed(computedMessage);
    if (!dirty) setMessageText(computedMessage);
  }
  function resetToComputed() {
    setMessageText(computedMessage);
    setDirty(false);
  }

  const [pending, start] = useTransition();

  /** Logs the share in the background and resets selection once it
   *  resolves — called from the WhatsApp link's onClick without blocking
   *  the browser's own navigation (see whatsAppHref below), and directly
   *  from Copy Message. */
  function logShareInBackground(channel?: "whatsapp") {
    if (!messageText.trim() || selectedId == null) return;
    const message = messageText;
    start(async () => {
      const res = await shareAvailabilitySelectionAction({ leadId, message, propertyCount: 1, channel });
      if (!res.ok) {
        toast.error(res.error ?? "Could not share");
        return;
      }
      if (channel === "whatsapp") toast.success("Logged — tap Send inside WhatsApp to deliver it.");
      setSelectedId(null);
      setPriceOverride("");
      setQuickReplyId(undefined);
      setDirty(false);
    });
  }

  function copyMessage() {
    if (!messageText.trim() || selectedId == null) return;
    navigator.clipboard.writeText(messageText).then(
      () => toast.success("Copied — paste it to the guest."),
      () => toast.success("Logged to the conversation — copy it from Activity & Notes to send manually"),
    );
    logShareInBackground();
  }

  /** A real `wa.me` link the staff member clicks directly, not a button
   *  that calls window.open() — a JS-triggered window.open can be silently
   *  blocked by a browser's popup blocker (confirmed still happening for a
   *  real user 2026-12-30 even with the previous synchronous-open
   *  workaround, which only reduces the odds, not eliminates them). A
   *  direct click on a real anchor is just normal browser navigation and is
   *  never blocked, by any browser, under any popup-blocker setting — the
   *  one fix that actually guarantees this opens. */
  function whatsAppHref(): string | undefined {
    const phone = lead.phoneNormalized || lead.phone.replace(/\D/g, "");
    if (!phone || !messageText.trim()) return undefined;
    return `https://wa.me/${phone}?text=${encodeURIComponent(messageText)}`;
  }
  const waHref = whatsAppHref();

  const effectivePrice = overrideNightly ?? selectedResult?.nightlyPrice ?? null;
  const priceLabel = effectivePrice != null ? `₹${Math.round(effectivePrice).toLocaleString("en-IN")}/night` : "";

  return (
    <section className="p-5">
      <h2 className="font-display text-base">Matching Properties</h2>
      <p className="mt-1 text-[11px] text-[#8A8072]">
        Search every Airbnb-listed property at once for live availability and pricing — same data as the
        Availability &amp; Pricing tool.
      </p>

      {!configured ? (
        <p className="mt-3 rounded-lg border border-[#E3B0AC] bg-[#F9E3E1] px-3 py-2 text-left text-[11px] text-[#8A3C37]">
          Live availability isn&apos;t configured on this server — a search can&apos;t be run right now.
        </p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 items-end gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3 lg:grid-cols-6">
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Dates</label>
              <Popover open={datesOpen} onOpenChange={setDatesOpen}>
                <PopoverTrigger
                  render={
                    <button type="button" className="w-full rounded-md border border-border bg-background px-3 py-2 text-left text-sm">
                      {checkIn && checkOut ? (
                        <span>
                          {formatDateDisplay(checkIn)} <span className="text-muted-foreground">→</span> {formatDateDisplay(checkOut)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Select check-in and check-out</span>
                      )}
                    </button>
                  }
                />
                <PopoverContent className="w-fit p-3" align="start">
                  <DayPicker
                    mode="range"
                    numberOfMonths={1}
                    resetOnSelect
                    defaultMonth={dateRange.from ?? new Date()}
                    selected={dateRange}
                    onSelect={(next) => {
                      if (!next) return;
                      setCheckIn(next.from ? dateToISO(next.from) : "");
                      setCheckOut(next.to ? dateToISO(next.to) : "");
                      if (next.from && next.to) setDatesOpen(false);
                    }}
                    disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }}
                    style={{ "--rdp-accent-color": "#5D7050", "--rdp-day-width": "38px", "--rdp-day-height": "38px" } as React.CSSProperties}
                  />
                  <div className="mt-2 flex justify-end">
                    <Button type="button" size="sm" onClick={() => setDatesOpen(false)}>
                      Done
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Adults</label>
              <Input type="number" min={1} value={adults} onChange={(e) => setAdults(Number(e.target.value))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Children</label>
              <Input type="number" min={0} value={children} onChange={(e) => setChildren(Number(e.target.value))} />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Property type</label>
              <Popover open={typeMenuOpen} onOpenChange={setTypeMenuOpen}>
                <PopoverTrigger
                  render={
                    <button
                      type="button"
                      className="flex w-full items-center justify-between rounded-md border border-border bg-background px-3 py-2 text-left text-sm"
                    >
                      <span className="truncate">
                        {selectedTypes.length === 0
                          ? "No types selected"
                          : selectedTypes.length === propertyTypes.length
                            ? "All types"
                            : selectedTypes.length <= 2
                              ? selectedTypes.join(", ")
                              : `${selectedTypes.length} types`}
                      </span>
                      <span className="ml-1 text-muted-foreground">▾</span>
                    </button>
                  }
                />
                {/* Portal-rendered (base-ui Popover) — same fix as the date
                    picker's overlap bug (2026-12-30): a hand-rolled absolute
                    div here had the exact same problem, reported again. */}
                <PopoverContent className="w-48 p-2" align="start">
                  <div className="mb-2 flex justify-between px-1 text-xs">
                    <button type="button" onClick={() => setSelectedTypes(propertyTypes)} className="text-[#5D7050] hover:underline">
                      Select all
                    </button>
                    <button type="button" onClick={() => setSelectedTypes([])} className="text-muted-foreground hover:underline">
                      Clear
                    </button>
                  </div>
                  <div className="max-h-56 overflow-y-auto">
                    {propertyTypes.map((t) => (
                      <label key={t} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted/50">
                        <input type="checkbox" checked={selectedTypes.includes(t)} onChange={() => toggleType(t)} />
                        {t}
                      </label>
                    ))}
                  </div>
                  <Button type="button" size="sm" className="mt-2 w-full" onClick={() => setTypeMenuOpen(false)}>
                    Done
                  </Button>
                </PopoverContent>
              </Popover>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Location</label>
              <Popover open={locationMenuOpen} onOpenChange={setLocationMenuOpen}>
                <PopoverTrigger
                  render={
                    <button
                      type="button"
                      className="flex w-full items-center justify-between rounded-md border border-border bg-background px-3 py-2 text-left text-sm"
                    >
                      <span className="truncate">
                        {selectedLocations.length === 0
                          ? "All locations"
                          : selectedLocations.length === locations.length
                            ? "All locations"
                            : selectedLocations.length <= 2
                              ? selectedLocations.map((l) => l.split(",")[0].trim()).join(", ")
                              : `${selectedLocations.length} locations`}
                      </span>
                      <span className="ml-1 text-muted-foreground">▾</span>
                    </button>
                  }
                />
                <PopoverContent className="w-56 p-2" align="start">
                  <div className="mb-2 flex justify-between px-1 text-xs">
                    <button type="button" onClick={() => setSelectedLocations(locations)} className="text-[#5D7050] hover:underline">
                      Select all
                    </button>
                    <button type="button" onClick={() => setSelectedLocations([])} className="text-muted-foreground hover:underline">
                      Clear
                    </button>
                  </div>
                  <div className="max-h-56 overflow-y-auto">
                    {locations.map((l) => (
                      <label key={l} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted/50">
                        <input type="checkbox" checked={selectedLocations.includes(l)} onChange={() => toggleLocation(l)} />
                        {l.split(",")[0].trim()}
                      </label>
                    ))}
                  </div>
                  <Button type="button" size="sm" className="mt-2 w-full" onClick={() => setLocationMenuOpen(false)}>
                    Done
                  </Button>
                </PopoverContent>
              </Popover>
            </div>

            <div className="col-span-2 sm:col-span-3 lg:col-span-6">
              <Button type="button" onClick={handleSearch} disabled={loading || nights === 0 || selectedTypes.length === 0}>
                {loading ? "Searching…" : `Search (${nights} night${nights === 1 ? "" : "s"})`}
              </Button>
              {!loading && (nights === 0 || selectedTypes.length === 0) && (
                <p className="mt-1.5 text-[11px] text-[#8A6B45]">
                  {nights === 0 ? "Pick check-in and check-out dates" : "Select at least one property type to enable search"}
                </p>
              )}
            </div>
          </div>

          {searchError && (
            <p className="mt-3 rounded-lg border border-[#E3B0AC] bg-[#F9E3E1] px-3 py-2 text-left text-[11px] text-[#8A3C37]">
              {searchError}
            </p>
          )}

          {!searched && !searchError && (
            <p className="mt-4 text-xs text-[#8A8072]">Select a property type and search to see matching properties.</p>
          )}

          {searched && results && (
            <>
              <ul className="mt-3 space-y-2">
                {results.length === 0 && <li className="text-xs text-[#8A8072]">No properties matched this search.</li>}
                {results.map((r) => {
                  const p = r.property;
                  const siteInfo = websiteInfoById[p.id];
                  // Only a property with a real earthystays.com page can be
                  // shared — staff explicitly asked that guests only ever
                  // see the site link, never a raw Airbnb one, and a
                  // property with no site page has no site link to give.
                  const shareable = !!siteInfo;
                  const isSelected = selectedId === p.id;
                  // The Desk's own property.name is internal/host-facing —
                  // show the site's real public name once matched (what a
                  // guest would actually be told), the Desk name only as a
                  // fallback for unmatched/unshareable rows.
                  const displayName = siteInfo?.name ?? p.name;
                  return (
                    <li
                      key={p.id}
                      className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 ${
                        isSelected ? "border-[#5D7050] bg-[hsl(100_20%_97%)]" : "border-[hsl(38_18%_90%)]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="selected-property"
                        checked={isSelected}
                        disabled={!shareable}
                        onChange={() => selectProperty(p.id)}
                        className="mt-1 h-4 w-4 shrink-0 border-border disabled:cursor-not-allowed disabled:opacity-40"
                        title={shareable ? undefined : "No website page for this property — can't share it with a guest"}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-xs font-medium text-[#2A2A2A]">
                            {displayName} <span className="font-normal text-[#8A8072]">· {p.code}</span>
                          </p>
                          <span className="flex shrink-0 items-center gap-2">
                            {siteInfo && (
                              <a
                                href={`/villas/${siteInfo.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#8A8072] hover:text-[#4A4235]"
                                aria-label={`Open ${displayName} on the site`}
                                title="View on site"
                              >
                                <FileText className="h-3.5 w-3.5" />
                              </a>
                            )}
                            {p.airbnb_url && (
                              <a
                                href={p.airbnb_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#8A8072] hover:text-[#4A4235]"
                                aria-label={`Open ${displayName}'s Airbnb listing (staff reference only — never shared with the guest)`}
                                title="Airbnb listing (staff reference only)"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#8A8072]">
                          {p.location ?? "—"} · {p.property_type} · up to {p.max_guests} guests
                          {!shareable && <span className="text-[#B36B1E]"> · no website page — can&apos;t share</span>}
                        </p>
                        <p className="admin-numeric mt-0.5 text-[11px]">
                          <span className={r.status === "available" ? "text-[#3E6B4C]" : "text-[#B36B1E]"}>
                            {AVAILABILITY_STATUS_LABEL[r.status]}
                          </span>
                          {r.nightlyPrice != null && (
                            <>
                              {" · "}₹{Math.round(r.nightlyPrice).toLocaleString("en-IN")}/night
                              {r.totalPrice != null && ` (₹${Math.round(r.totalPrice).toLocaleString("en-IN")} total)`}
                            </>
                          )}
                        </p>
                        {isSelected && (
                          <div className="mt-2 rounded-md bg-[hsl(38_30%_97%)] p-2">
                            <label className="block text-[11px] font-medium text-[#4A4235]">
                              Your price for this guest (₹/night)
                            </label>
                            <Input
                              value={priceOverride}
                              onChange={(e) => setPriceOverride(e.target.value)}
                              type="number"
                              min={0}
                              placeholder={r.nightlyPrice != null ? `Leave blank to use ₹${Math.round(r.nightlyPrice).toLocaleString("en-IN")}/night` : "Enter a price to quote"}
                              className="mt-1 h-8 bg-white text-xs"
                            />
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Share with Guest — sits directly under the search + results,
                  one column, per direct request (not a separate side card). */}
              <div className="mt-5 border-t border-[hsl(38_18%_90%)] pt-4">
                <h3 className="font-display text-sm">Share with Guest</h3>
                {!selectedResult ? (
                  <p className="mt-2 text-xs text-[#8A8072]">Select a property above to build a message.</p>
                ) : !selectedSiteInfo ? (
                  <p className="mt-2 text-xs text-[#B36B1E]">
                    {selectedResult.property.name} has no website page, so it can&apos;t be shared — pick a different property.
                  </p>
                ) : (
                  <>
                    <p className="mt-1 text-[11px] text-[#8A8072]">
                      {selectedSiteInfo.name}
                      {priceLabel ? ` · ${priceLabel}` : ""}
                    </p>
                    {savedReplies.length > 0 && (
                      <Select value={quickReplyId} onValueChange={(v) => setQuickReplyId(v ?? undefined)}>
                        <SelectTrigger className="mt-3 h-8 text-xs">
                          <SelectValue placeholder="Opening note from Quick Replies (optional)">
                            {(v: string | null) => {
                              const r = v ? savedReplies.find((r) => r.id === v) : undefined;
                              return r ? `${QUICK_REPLY_CATEGORY_LABEL[r.category]} — ${r.title}` : "Opening note from Quick Replies (optional)";
                            }}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {savedReplies.map((r) => (
                            <SelectItem key={r.id} value={r.id}>
                              {QUICK_REPLY_CATEGORY_LABEL[r.category]} — {r.title}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}

                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[#4A4235]">Message Preview</span>
                      {dirty && (
                        <button type="button" onClick={resetToComputed} className="text-[11px] text-[#8A8072] underline hover:text-[#4A4235]">
                          Reset to computed message
                        </button>
                      )}
                    </div>
                    <Textarea
                      value={messageText}
                      onChange={(e) => {
                        setMessageText(e.target.value);
                        setDirty(true);
                      }}
                      rows={6}
                      className="mt-1.5 bg-[hsl(38_30%_97%)] text-xs"
                    />

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <Button
                        size="sm"
                        className="bg-[#25D366] text-white hover:bg-[#1DA851]"
                        disabled={!waHref}
                        render={
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => logShareInBackground("whatsapp")}
                          />
                        }
                      >
                        Open in WhatsApp
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={copyMessage} disabled={pending || !messageText.trim()}>
                        {pending ? "Sharing…" : "Copy Message"}
                      </Button>
                    </div>
                    <p className="mt-2 text-center text-[10px] text-[#8A8072]">
                      Either way, you still tap Send yourself — nothing here is sent automatically.
                    </p>
                  </>
                )}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

function AiAssistantCard({
  leadId,
  lead,
  matches,
  drafts,
}: {
  leadId: string;
  lead: LeadRow;
  matches: PropertyMatch[];
  drafts: AiDraftRow[];
}) {
  const [template, setTemplate] = useState<AiPromptTemplate>("draft_reply");
  const [draftText, setDraftText] = useState("");
  const [pending, start] = useTransition();

  const prompt = useMemo(() => buildPrompt(template, lead, matches), [template, lead, matches]);

  function copyPrompt() {
    navigator.clipboard.writeText(prompt).then(
      () => toast.success("Prompt copied — paste it into Claude"),
      () => toast.error("Could not copy"),
    );
  }

  function saveDraft() {
    start(async () => {
      const res = await createAiDraftAction({
        leadId,
        template,
        promptText: prompt,
        draftText: draftText.trim() || undefined,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Could not save draft");
        return;
      }
      toast.success("Draft saved");
      setDraftText("");
    });
  }

  function setStatus(id: string, status: (typeof AI_DRAFT_STATUSES)[number]) {
    start(async () => {
      const res = await updateAiDraftStatusAction({ id, status }, leadId);
      if (!res.ok) toast.error(res.error ?? "Could not update");
    });
  }

  // The status move to COPIED is the business-meaningful step (it unlocks
  // "Mark sent") — it must never be blocked on the Clipboard API, which can
  // hang indefinitely without permission rather than cleanly rejecting.
  function copyApproved(draft: AiDraftRow) {
    const text = draft.editedText ?? draft.draftText ?? "";
    navigator.clipboard
      .writeText(text)
      .then(
        () => toast.success("Copied — paste it to the guest, then mark it sent"),
        () => toast.error("Couldn't copy automatically — select the text above and copy it manually"),
      );
    setStatus(draft.id, "COPIED");
  }

  function markSent(id: string) {
    start(async () => {
      const res = await markAiDraftSentAction(id, leadId);
      if (!res.ok) toast.error(res.error ?? "Could not mark sent");
      else toast.success("Logged to the conversation as sent");
    });
  }

  return (
    <section className="rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-5">
      <h2 className="font-display text-base">AI Reply Assistant</h2>
      <p className="mt-1 text-[11px] text-[#8A8072]">
        No API is called. Copy the prompt into Claude yourself, paste the reply back, then approve before using it.
      </p>

      <div className="mt-3 grid gap-2">
        <Select value={template} onValueChange={(v) => v && setTemplate(v as AiPromptTemplate)}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue>{(v: AiPromptTemplate) => PROMPT_TEMPLATE_LABEL[v]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(PROMPT_TEMPLATE_LABEL) as AiPromptTemplate[]).map((t) => (
              <SelectItem key={t} value={t}>
                {PROMPT_TEMPLATE_LABEL[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Textarea readOnly value={prompt} rows={5} className="bg-[hsl(38_30%_97%)] font-mono text-[11px]" />
        <Button type="button" size="sm" variant="outline" onClick={copyPrompt}>
          <Copy className="h-3.5 w-3.5" /> Copy prompt
        </Button>
        <Textarea
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          rows={3}
          placeholder="Paste Claude's reply here…"
          className="bg-white text-xs"
        />
        <Button type="button" size="sm" onClick={saveDraft} disabled={pending}>
          {pending ? "Saving…" : "Save as draft"}
        </Button>
      </div>

      {drafts.length > 0 && (
        <ul className="mt-4 space-y-2 border-t border-[hsl(38_18%_92%)] pt-3">
          {drafts.map((d) => (
            <li key={d.id} className="rounded-lg border border-[hsl(38_18%_90%)] px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[#4A4235]">{PROMPT_TEMPLATE_LABEL[d.template as AiPromptTemplate]}</span>
                <span className="rounded-full bg-[hsl(38_18%_92%)] px-2 py-0.5 text-[10px] text-[#8A8072]">{d.status}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-xs text-[#2A2A2A]">{d.editedText ?? d.draftText}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {d.status === "DRAFT" && (
                  <>
                    <button
                      type="button"
                      onClick={() => setStatus(d.id, "APPROVED")}
                      disabled={pending}
                      className="rounded-full bg-[#D8E9DD] px-2 py-1 text-[10px] font-medium text-[#3E6B4C] hover:opacity-80"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatus(d.id, "REJECTED")}
                      disabled={pending}
                      className="rounded-full bg-[#E5D5CD] px-2 py-1 text-[10px] font-medium text-[#8A6B5F] hover:opacity-80"
                    >
                      Reject
                    </button>
                  </>
                )}
                {d.status === "APPROVED" && (
                  <button
                    type="button"
                    onClick={() => copyApproved(d)}
                    disabled={pending}
                    className="rounded-full bg-[#EDE5F7] px-2 py-1 text-[10px] font-medium text-[#6B5091] hover:opacity-80"
                  >
                    Copy
                  </button>
                )}
                {d.status === "COPIED" && (
                  <button
                    type="button"
                    onClick={() => markSent(d.id)}
                    disabled={pending}
                    className="rounded-full bg-[#F9DAC8] px-2 py-1 text-[10px] font-medium text-[#D9855A] hover:opacity-80"
                  >
                    Mark sent
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
