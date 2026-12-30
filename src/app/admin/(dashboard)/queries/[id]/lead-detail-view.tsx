"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type Dispatch, type SetStateAction } from "react";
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
import type { PropertyMatch, AvailabilityCheckStatus, MatchingPropertiesResult } from "@/lib/queries/property-matching";
import { buildPropertySharingMessage } from "@/lib/queries/property-sharing-message";
import { buildPrompt, PROMPT_TEMPLATE_LABEL, type AiPromptTemplate } from "@/lib/queries/ai-prompt";
import { renderReplyTemplate, QUICK_REPLY_CATEGORY_LABEL } from "@/lib/queries/quick-reply-render";
import {
  addTimelineEntryAction,
  createFollowUpAction,
  completeFollowUpAction,
  rescheduleFollowUpAction,
  shareSelectedPropertiesAction,
  createAiDraftAction,
  updateAiDraftStatusAction,
  markAiDraftSentAction,
  updateLeadCriteriaAction,
} from "./actions";

type AccountOption = { id: string; name: string; kind: "whatsapp" | "instagram" };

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
  availabilityCheck: initialAvailabilityCheck,
  aiDrafts,
  savedReplies,
}: {
  lead: LeadRow;
  timeline: LeadActivityRow[];
  followUps: LeadFollowUpRow[];
  staff: StaffOption[];
  accounts: AccountOption[];
  matches: PropertyMatch[];
  availabilityCheck: AvailabilityCheckStatus;
  aiDrafts: AiDraftRow[];
  savedReplies: SavedReplyRow[];
}) {
  const staffById = new Map(staff.map((s) => [s.id, s]));
  const openFollowUps = followUps.filter((f) => !f.isCompleted);
  const completedFollowUps = followUps.filter((f) => f.isCompleted);

  // The page renders instantly with list-price candidates only — live
  // availability/pricing is fetched on demand (the "Check availability"
  // button in PropertyMatchingCard), so matches/availabilityCheck live here
  // as state rather than being used directly from props.
  const [matches, setMatches] = useState(initialMatches);
  const [availabilityCheck, setAvailabilityCheck] = useState(initialAvailabilityCheck);

  // Shared across Matching Properties, the quick-reply composer, and the AI
  // Assistant, so all three agree on "what's actually selected to quote" —
  // defaults to the single best live-verified-and-available match, if any,
  // rather than forcing staff to re-pick it on every visit. At first mount
  // nothing is ever live-verified yet (the check hasn't run), so this only
  // actually picks something once a completed check updates `matches` below.
  const [selected, setSelected] = useState<Set<string>>(() => {
    const bestMatch = matches.find((m) => m.liveVerified && m.liveStatus === "available");
    return new Set(bestMatch ? [bestMatch.slug] : []);
  });

  // `initialMatches` is recomputed server-side on every request (e.g. after
  // a guest-count or stay-date edit via revalidatePath), but this component
  // itself is never remounted. Re-syncs local state from fresh props (so an
  // edited stay date correctly resets to "not yet checked" instead of
  // keeping a stale live result) and prunes any selected slug that dropped
  // out of the new candidates (e.g. party size now exceeds its maxGuests) —
  // otherwise it'd silently vanish from the list while its slug lingered in
  // `selected`, inflating the share count and permanently occupying one of
  // the 7 selection slots. Adjusted during render (React's documented
  // pattern for this) rather than in an effect, so there's no extra render
  // flash of the stale state before it's pruned.
  const [prevInitialMatches, setPrevInitialMatches] = useState(initialMatches);
  if (initialMatches !== prevInitialMatches) {
    setPrevInitialMatches(initialMatches);
    setMatches(initialMatches);
    setAvailabilityCheck(initialAvailabilityCheck);
    const validSlugs = new Set(initialMatches.map((m) => m.slug));
    setSelected((prev) => {
      const next = new Set([...prev].filter((slug) => validSlugs.has(slug)));
      return next.size === prev.size ? prev : next;
    });
  }

  /** Called once a search resolves — updates the shared matches/
   *  availabilityCheck, and auto-picks the best verified-and-available match
   *  if staff haven't manually selected anything yet (mirrors the intent of
   *  the `selected` initializer above, which can't fire until real data
   *  exists).
   *
   *  The search bar is now always editable and re-runnable (previously dates
   *  were a one-time entry) — so a staff member can select properties, then
   *  change criteria and search again, getting back a genuinely different
   *  candidate set. Silently keeping stale slugs in `selected` would leave
   *  the Share column computing an empty message and quietly disabling
   *  "Open in WhatsApp"/"Copy Message" with zero explanation (reported
   *  2026-12-30 as "nothing opens at all"). Pruned here, with a toast only
   *  when something staff had actually chosen just got dropped — never
   *  silent. */
  function onAvailabilityChecked(result: MatchingPropertiesResult) {
    setMatches(result.matches);
    setAvailabilityCheck(result.availabilityCheck);
    const validSlugs = new Set(result.matches.map((m) => m.slug));
    setSelected((prev) => {
      const next = new Set([...prev].filter((slug) => validSlugs.has(slug)));
      if (prev.size > 0 && next.size < prev.size) {
        toast.error("Your previous selection no longer matches this search — please re-select properties to share.");
        return next;
      }
      if (next.size > 0) return next;
      const bestMatch = result.matches.find((m) => m.liveVerified && m.liveStatus === "available");
      return bestMatch ? new Set([bestMatch.slug]) : next;
    });
  }

  const selectedMatches = matches.filter((m) => selected.has(m.slug));

  // Staff's own quote per property, keyed by slug — lifted up from the
  // Matching Properties column so the Share-with-Guest column (which needs
  // to read it to build the live message) and the property list (which
  // needs to edit it) both see the same state.
  const [priceOverrides, setPriceOverrides] = useState<Record<string, string>>({});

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

      {/* Primary workspace — the core open → understand → match → quote →
          share loop: Guest Details full-width on top, then Matching
          Properties/Share with Guest side by side below it (and stacked,
          same order, below lg). One shared card throughout — a thin rule
          between sections rather than separate bordered boxes, so it reads
          as a single workspace instead of stacked apps. */}
      <div className="mt-6 overflow-hidden rounded-2xl border border-[hsl(38_18%_88%)] bg-white">
        <div className="border-b border-[hsl(38_18%_90%)]">
          <GuestDetailsCard lead={lead} accounts={accounts} />
        </div>
        <div className="grid grid-cols-1 divide-y divide-[hsl(38_18%_90%)] lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:divide-x lg:divide-y-0">
          <PropertyMatchingCard
            leadId={lead.id}
            lead={lead}
            matches={matches}
            availabilityCheck={availabilityCheck}
            onAvailabilityChecked={onAvailabilityChecked}
            selected={selected}
            setSelected={setSelected}
            priceOverrides={priceOverrides}
            setPriceOverrides={setPriceOverrides}
          />
          <ShareWithGuestCard
            leadId={lead.id}
            lead={lead}
            matches={matches}
            selected={selected}
            setSelected={setSelected}
            priceOverrides={priceOverrides}
            setPriceOverrides={setPriceOverrides}
            savedReplies={savedReplies}
          />
        </div>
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
            matches={selectedMatches.length > 0 ? selectedMatches : matches}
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

function PropertyMatchingCard({
  leadId,
  lead,
  matches,
  availabilityCheck,
  onAvailabilityChecked,
  selected,
  setSelected,
  priceOverrides,
  setPriceOverrides,
}: {
  leadId: string;
  lead: LeadRow;
  matches: PropertyMatch[];
  availabilityCheck: AvailabilityCheckStatus;
  onAvailabilityChecked: (result: MatchingPropertiesResult) => void;
  selected: Set<string>;
  setSelected: Dispatch<SetStateAction<Set<string>>>;
  priceOverrides: Record<string, string>;
  setPriceOverrides: Dispatch<SetStateAction<Record<string, string>>>;
}) {
  function toggle(slug: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else if (next.size < 7) next.add(slug);
      else toast.error("You can share at most 7 properties at once");
      return next;
    });
  }

  // Reveals the custom-price input only once asked for, per property — most
  // shares never use it, so an empty box on every selected row was just
  // clutter. A slug that already has a saved value stays expanded so an
  // existing quote is never hidden.
  const [expandedOverrides, setExpandedOverrides] = useState<Set<string>>(new Set());

  // Staff explicitly asked not to show any price — verified or unverified
  // list price — until the guest's dates and party size are actually on
  // file, so a price never gets quoted (even informally, even by staff
  // glancing at this list) before that's captured.
  const hasDatesAndGuests = !!(lead.checkIn && lead.checkOut && (lead.adultsCount ?? 0) > 0);

  // Staff explicitly asked not to show any property at all — not even an
  // unverified placeholder row — unless a search genuinely succeeded. A
  // timeout/error used to still reveal the stale list-price fallback, which
  // (once the Desk's real-world latency made almost every real search time
  // out) looked indistinguishable from "properties just showing up." Staff
  // can still deliberately opt into that same fallback via "Show anyway".
  const hasSucceeded = availabilityCheck === "ok";
  const [showAnyway, setShowAnyway] = useState(false);
  const revealList = hasSucceeded || showAnyway;

  // The live Airbnb lookup behind this can take up to
  // QUERY_DETAIL_SEARCH_TIMEOUT_MS (raised from an original 8s after real
  // production use showed the Desk commonly takes longer than that) —
  // explicit, staff-triggered, never automatic on page load, so a query
  // that's only being glanced at never makes the Desk do a live search. The
  // elapsed-seconds label and the completion toast exist so a real wait
  // reads as "still working," not "frozen."
  const [checking, setChecking] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  function checkAvailability() {
    setChecking(true);
    setElapsedSeconds(0);
    const startedAt = Date.now();
    const tick = setInterval(() => setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    fetch(`/api/admin/queries/${leadId}/live-availability`)
      .then((res) => res.json())
      .then((data: MatchingPropertiesResult) => {
        onAvailabilityChecked(data);
        toast[data.availabilityCheck === "ok" ? "success" : "error"](
          data.availabilityCheck === "ok" ? "Live pricing updated" : "Couldn't verify live pricing — search timed out or failed",
        );
      })
      .catch(() => {
        onAvailabilityChecked({ matches, availabilityCheck: "error" });
        toast.error("Couldn't verify live pricing — search timed out or failed");
      })
      .finally(() => {
        clearInterval(tick);
        setChecking(false);
      });
  }

  // One persistent search form — replaces the old split between a no-dates
  // quick form and a bare "Check availability" button for a dated lead.
  // Pre-filled from whatever's already saved on the lead, editable every
  // time, so staff always have full manual control over exactly what's
  // being searched (dates, adults, children, property type, location)
  // instead of relying on whatever Guest Details happened to have saved.
  const [pending, startCriteria] = useTransition();
  const [searchCheckIn, setSearchCheckIn] = useState(lead.checkIn ?? "");
  const [searchCheckOut, setSearchCheckOut] = useState(lead.checkOut ?? "");
  const [datesOpen, setDatesOpen] = useState(false);
  const [searchAdults, setSearchAdults] = useState(String(lead.adultsCount ?? 1));
  const [searchChildren, setSearchChildren] = useState(String(lead.childrenCount ?? 0));
  const [searchPropertyType, setSearchPropertyType] = useState<string | undefined>(lead.propertyType ?? undefined);
  const [searchLocation, setSearchLocation] = useState(lead.preferredLocation ?? "");

  const dateRange: DateRange = { from: isoToDate(searchCheckIn), to: isoToDate(searchCheckOut) };

  function runSearch() {
    if (!searchCheckIn || !searchCheckOut) {
      toast.error("Pick both check-in and check-out dates");
      return;
    }
    if (searchCheckOut <= searchCheckIn) {
      toast.error("Check-out must be after check-in");
      return;
    }
    startCriteria(async () => {
      const res = await updateLeadCriteriaAction({
        id: leadId,
        checkIn: searchCheckIn,
        checkOut: searchCheckOut,
        adultsCount: Number(searchAdults) || 1,
        childrenCount: Number(searchChildren) || 0,
        preferredLocation: searchLocation.trim() || undefined,
        propertyType: searchPropertyType || undefined,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Could not save search criteria");
        return;
      }
      setShowAnyway(false);
      checkAvailability();
    });
  }

  return (
    <section className="min-w-0 p-5">
      <h2 className="font-display text-base">Matching Properties</h2>
      <p className="mt-1 text-[11px] text-[#8A8072]">
        From the site&apos;s own listings. Prices marked &ldquo;not verified&rdquo; are list price only — never a live quote.
      </p>

      {/* Laid out to match /admin/availability's own search bar exactly
          (same field order, labels, grid) per direct request — this is a
          per-lead version of that page's search, not a different design. */}
      <div className="mt-3 grid grid-cols-2 items-end gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3 lg:grid-cols-6">
        <div className="col-span-2">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Dates</label>
          <Popover open={datesOpen} onOpenChange={setDatesOpen}>
            <PopoverTrigger
              render={
                <button
                  type="button"
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-left text-sm"
                >
                  {searchCheckIn && searchCheckOut ? (
                    <span>
                      {formatDateDisplay(searchCheckIn)} <span className="text-muted-foreground">→</span> {formatDateDisplay(searchCheckOut)}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Select check-in and check-out</span>
                  )}
                </button>
              }
            />
            {/* Portal-rendered (base-ui Popover) — not a hand-rolled absolute
                div — so it always floats above the rest of this form instead
                of risking a local stacking-context bug where sibling fields
                paint over it (reported 2026-12-30, the original hand-rolled
                version did exactly that). */}
            <PopoverContent className="w-fit p-3" align="start">
              <DayPicker
                mode="range"
                numberOfMonths={1}
                resetOnSelect
                defaultMonth={dateRange.from ?? new Date()}
                selected={dateRange}
                onSelect={(next) => {
                  if (!next) return;
                  setSearchCheckIn(next.from ? dateToISO(next.from) : "");
                  setSearchCheckOut(next.to ? dateToISO(next.to) : "");
                  if (next.from && next.to) setDatesOpen(false);
                }}
                disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }}
                style={
                  { "--rdp-accent-color": "#5D7050", "--rdp-day-width": "38px", "--rdp-day-height": "38px" } as React.CSSProperties
                }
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
          <Input value={searchAdults} onChange={(e) => setSearchAdults(e.target.value)} type="number" min={1} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Children</label>
          <Input value={searchChildren} onChange={(e) => setSearchChildren(e.target.value)} type="number" min={0} />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Property type</label>
          <Select value={searchPropertyType} onValueChange={(v) => setSearchPropertyType(v ?? undefined)}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Any type">
                {(v: string | null) => (v ? v[0].toUpperCase() + v.slice(1) : "Any type")}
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
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Location</label>
          <Input
            value={searchLocation}
            onChange={(e) => setSearchLocation(e.target.value)}
            placeholder="Any location"
          />
        </div>

        <div className="col-span-2 sm:col-span-3 lg:col-span-6">
          <Button type="button" onClick={runSearch} disabled={pending || checking}>
            {pending ? "Saving…" : checking ? `Searching… ${elapsedSeconds}s` : "Search availability"}
          </Button>
        </div>
      </div>

      {matches.length > 0 && availabilityCheck === "not_configured" && (
        <p className="mt-3 rounded-lg border border-[#E3B0AC] bg-[#F9E3E1] px-3 py-2 text-left text-[11px] text-[#8A3C37]">
          Live availability isn&apos;t configured on this server — a search can&apos;t be run right now.
        </p>
      )}

      {matches.length > 0 && availabilityCheck === "error" && !showAnyway && (
        <div className="mt-3 rounded-lg border border-[#E3B0AC] bg-[#F9E3E1] px-3 py-2 text-left text-[11px] text-[#8A3C37]">
          <p>Couldn&apos;t verify live pricing — the search timed out or failed. Don&apos;t rely on availability until a search succeeds.</p>
          <div className="mt-2 flex gap-4">
            <button type="button" onClick={checkAvailability} disabled={checking} className="underline hover:text-[#5a2b27]">
              {checking ? `Trying again… ${elapsedSeconds}s` : "Try again"}
            </button>
            <button type="button" onClick={() => setShowAnyway(true)} className="underline hover:text-[#5a2b27]">
              Show list prices anyway
            </button>
          </div>
        </div>
      )}

      {!revealList && availabilityCheck !== "error" && availabilityCheck !== "not_configured" && (
        <p className="mt-4 text-xs text-[#8A8072]">Fill in the dates above and search to see matching properties.</p>
      )}

      {revealList && (
      <ul className="mt-3 space-y-2">
        {matches.length === 0 && <li className="text-xs text-[#8A8072]">No matching properties for these requirements yet.</li>}
        {matches.map((m) => (
          <li key={m.slug} className="flex items-start gap-2.5 rounded-lg border border-[hsl(38_18%_90%)] px-3 py-2.5">
            <input
              type="checkbox"
              checked={selected.has(m.slug)}
              onChange={() => toggle(m.slug)}
              className="mt-1 h-4 w-4 shrink-0 rounded border-border"
            />
            {m.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- small thumbnail inside a dense list row, not worth next/image's overhead here
              <img src={m.imageUrl} alt="" className="mt-0.5 h-12 w-12 shrink-0 rounded-md object-cover" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="truncate text-xs font-medium text-[#2A2A2A]">{m.name}</p>
                <span className="flex shrink-0 items-center gap-2">
                  {m.brochureUrl && (
                    <a
                      href={m.brochureUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#8A8072] hover:text-[#4A4235]"
                      aria-label={`Open ${m.name}'s brochure PDF`}
                      title="Brochure PDF available"
                    >
                      <FileText className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <a
                    href={m.propertyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#8A8072] hover:text-[#4A4235]"
                    aria-label={`Open ${m.name}`}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </span>
              </div>
              <p className="text-[11px] text-[#8A8072]">
                {[m.city, m.state].filter(Boolean).join(", ")} · {m.bedrooms} BHK · up to {m.maxGuests} guests
                {m.hasPrivatePool ? " · private pool" : ""}
              </p>
              <p className="admin-numeric mt-0.5 text-[11px]">
                {!hasDatesAndGuests ? (
                  <span className="text-[#8A8072]">Set dates &amp; guest count to see pricing</span>
                ) : m.liveVerified ? (
                  <span className="text-[#3E6B4C]">
                    {m.liveNightlyPrice != null ? `₹${Math.round(m.liveNightlyPrice).toLocaleString("en-IN")}/night` : "price pending"} · {m.liveStatus}
                  </span>
                ) : (
                  <span className="text-[#B36B1E]">from ₹{Math.round(m.listPricePerNight).toLocaleString("en-IN")}/night · not verified</span>
                )}
              </p>
              {selected.has(m.slug) && hasDatesAndGuests &&
                (expandedOverrides.has(m.slug) || priceOverrides[m.slug] ? (
                  <Input
                    autoFocus={expandedOverrides.has(m.slug) && !priceOverrides[m.slug]}
                    value={priceOverrides[m.slug] ?? ""}
                    onChange={(e) => setPriceOverrides((prev) => ({ ...prev, [m.slug]: e.target.value }))}
                    type="number"
                    min={0}
                    placeholder="Your quote for this guest (₹/night)"
                    className="mt-1.5 h-7 bg-white text-[11px]"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setExpandedOverrides((prev) => new Set(prev).add(m.slug))}
                    className="mt-1 text-[11px] text-[#8A8072] underline hover:text-[#4A4235]"
                  >
                    + Add custom price
                  </button>
                ))}
            </div>
          </li>
        ))}
      </ul>
      )}
    </section>
  );
}

function ShareWithGuestCard({
  leadId,
  lead,
  matches,
  selected,
  setSelected,
  priceOverrides,
  setPriceOverrides,
  savedReplies,
}: {
  leadId: string;
  lead: LeadRow;
  matches: PropertyMatch[];
  selected: Set<string>;
  setSelected: Dispatch<SetStateAction<Set<string>>>;
  priceOverrides: Record<string, string>;
  setPriceOverrides: Dispatch<SetStateAction<Record<string, string>>>;
  savedReplies: SavedReplyRow[];
}) {
  const [pending, start] = useTransition();
  const [quickReplyId, setQuickReplyId] = useState<string | undefined>(undefined);

  const selectedMatches = matches.filter((m) => selected.has(m.slug));
  const quickReply = savedReplies.find((r) => r.id === quickReplyId);
  const customNote = quickReply ? renderQuickReplyBody(quickReply, lead, selectedMatches[0]) : undefined;

  const overridesForMessage: Record<string, number> = {};
  for (const [slug, raw] of Object.entries(priceOverrides)) {
    if (selected.has(slug) && raw.trim()) {
      const n = Number(raw);
      if (Number.isFinite(n) && n >= 0) overridesForMessage[slug] = n;
    }
  }
  const computedMessage =
    selectedMatches.length > 0
      ? buildPropertySharingMessage(lead, selectedMatches, { customNote, priceOverrides: overridesForMessage })
      : "";

  // Live-updates as selection/overrides/opening-note change — but once
  // staff types into the textarea below, stop overwriting it (same
  // philosophy already applied server-side at shareSelectedPropertiesAction:
  // an edited message is logged verbatim, never silently regenerated out
  // from under a staff edit). Adjusted during render, same documented
  // pattern already used elsewhere on this page (e.g. LeadDetailView's
  // `selected` pruning), rather than an effect.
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

  /** Logs the (possibly staff-edited) message as sent, then resets the
   *  shared selection state — the one step both "Copy Message" and "Open in
   *  WhatsApp" share, since the only thing that differs between them is how
   *  the text actually reaches the guest. */
  function logShareAndReset(onLogged: (message: string) => void, channel?: "whatsapp") {
    if (!messageText.trim() || selected.size === 0) return;
    const message = messageText;
    start(async () => {
      const res = await shareSelectedPropertiesAction({ leadId, slugs: [...selected], message, channel });
      if (!res.ok) {
        toast.error(res.error ?? "Could not share");
        return;
      }
      onLogged(message);
      setSelected(new Set());
      setPriceOverrides({});
      setQuickReplyId(undefined);
      setDirty(false);
    });
  }

  function copyMessage() {
    logShareAndReset((message) => {
      navigator.clipboard.writeText(message).then(
        () => toast.success("Copied — paste it to the guest."),
        () => toast.success("Logged to the conversation — copy it from Activity & Notes to send manually"),
      );
    });
  }

  /** Opens WhatsApp with the guest's chat already showing this exact text in
   *  the compose box — staff still has to tap Send themselves inside
   *  WhatsApp (never sent via any API), but there's no more copy/switch-
   *  app/paste. Falls back to the clipboard-copy flow when the lead has no
   *  usable phone number rather than silently doing nothing.
   *
   *  The tab is opened HERE, synchronously, in direct response to the click
   *  — not inside logShareAndReset's async callback. Browsers only block a
   *  window.open() that happens *after* an await (exactly what the old code
   *  did, waiting on the share-logging server action first), since that no
   *  longer looks like a direct response to the user's click. Opening a
   *  blank tab now and redirecting it once the share is actually logged
   *  sidesteps that entirely — redirecting an already-open tab is never
   *  blocked. (Deliberately omits `noopener` so this reference survives;
   *  `noreferrer` alone still keeps our URL out of wa.me's referer header.) */
  function openInWhatsApp() {
    const phone = lead.phoneNormalized || lead.phone.replace(/\D/g, "");
    if (!phone) {
      toast.error("No usable phone number on this lead — use Copy Message instead");
      return;
    }
    const tab = window.open("", "_blank", "noreferrer");
    logShareAndReset((message) => {
      const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
      if (tab) {
        tab.location.href = url;
      } else {
        // The synchronous open itself got blocked (rare) — still try, as a
        // same-tick response to this callback.
        window.open(url, "_blank", "noreferrer");
      }
      toast.success("Opened in WhatsApp — tap Send there to deliver it.");
    }, "whatsapp");
  }

  // One-line summary ("3 properties · ₹18,000–65,000/night") so staff can
  // confirm what's about to be sent without reading the full message below —
  // a custom quote always wins over list/live price, same rule the message
  // itself follows.
  const effectivePrices = selectedMatches.map(
    (m) => overridesForMessage[m.slug] ?? (m.liveVerified && m.liveNightlyPrice != null ? m.liveNightlyPrice : m.listPricePerNight),
  );
  const minPrice = effectivePrices.length > 0 ? Math.min(...effectivePrices) : 0;
  const maxPrice = effectivePrices.length > 0 ? Math.max(...effectivePrices) : 0;
  const priceRange =
    minPrice === maxPrice
      ? `₹${Math.round(minPrice).toLocaleString("en-IN")}/night`
      : `₹${Math.round(minPrice).toLocaleString("en-IN")}–${Math.round(maxPrice).toLocaleString("en-IN")}/night`;
  const hasDatesAndGuests = !!(lead.checkIn && lead.checkOut && (lead.adultsCount ?? 0) > 0);

  return (
    <section className="min-w-0 p-5">
      <h2 className="font-display text-base">Share with Guest</h2>

      {selectedMatches.length === 0 ? (
        <p className="mt-3 text-xs text-[#8A8072]">Select properties from the middle column to build a message.</p>
      ) : (
        <>
          <p className="mt-1 text-[11px] text-[#8A8072]">
            {selectedMatches.length} {selectedMatches.length === 1 ? "property" : "properties"}
            {hasDatesAndGuests ? ` · ${priceRange}` : ""}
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

          <div className="sticky bottom-4 mt-3 grid gap-2 lg:static">
            <Button
              type="button"
              size="sm"
              className="bg-[#25D366] text-white shadow-lg hover:bg-[#1DA851] lg:shadow-none"
              onClick={openInWhatsApp}
              disabled={pending || !messageText.trim()}
            >
              {pending ? "Opening…" : "Open in WhatsApp"}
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
