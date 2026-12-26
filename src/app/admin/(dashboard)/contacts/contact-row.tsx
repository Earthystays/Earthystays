"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { MarketingContactRow, MarketingConsentEventRow, LeadRow } from "@/db/schema";
import { setContactConsentAction, setContactStatusAction } from "./actions";
import { getContactDetailsAction } from "./details-action";

const CHANNEL_LABEL: Record<string, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  website: "Website",
  phone_call: "Phone Call",
  other: "Other",
};

const DATE_LONG = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export function ContactRow({ contact }: { contact: MarketingContactRow }) {
  const [pending, start] = useTransition();
  const [expanded, setExpanded] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [events, setEvents] = useState<MarketingConsentEventRow[]>([]);
  const [leads, setLeads] = useState<LeadRow[]>([]);

  function toggleExpand() {
    const next = !expanded;
    setExpanded(next);
    if (next && !loaded) {
      start(async () => {
        const { events, leads } = await getContactDetailsAction(contact.id, contact.phoneNormalized);
        setEvents(events);
        setLeads(leads);
        setLoaded(true);
      });
    }
  }

  function toggleConsent() {
    start(async () => {
      const res = await setContactConsentAction({
        id: contact.id,
        isOptedIn: !contact.isOptedIn,
        source: "admin",
      });
      if (!res.ok) toast.error(res.error ?? "Could not update");
      else toast.success(contact.isOptedIn ? "Opted out" : "Opted in");
    });
  }

  function toggleStatus() {
    start(async () => {
      const res = await setContactStatusAction({
        id: contact.id,
        status: contact.status === "active" ? "suppressed" : "active",
      });
      if (!res.ok) toast.error(res.error ?? "Could not update");
      else toast.success(contact.status === "active" ? "Suppressed" : "Reactivated");
    });
  }

  return (
    <>
      <tr className="border-b border-[hsl(38_18%_94%)] last:border-0 hover:bg-[hsl(38_30%_97%)]">
        <td className="px-4 py-3">
          <button type="button" onClick={toggleExpand} className="flex items-center gap-1.5 text-left">
            {expanded ? <ChevronDown className="h-3.5 w-3.5 text-[#8A8072]" /> : <ChevronRight className="h-3.5 w-3.5 text-[#8A8072]" />}
            <span className="truncate font-medium text-[#2A2A2A]">{contact.name || "—"}</span>
          </button>
        </td>
        <td className="admin-numeric px-4 py-3 text-[12px] text-[#4A4235]">{contact.phoneNormalized}</td>
        <td className="px-4 py-3 text-[12px] text-[#4A4235]">{contact.email || "—"}</td>
        <td className="px-4 py-3 text-[12px] text-[#4A4235]">
          {contact.firstSeenSource ? CHANNEL_LABEL[contact.firstSeenSource] : "—"}
        </td>
        <td className="px-4 py-3">
          <button
            type="button"
            onClick={toggleConsent}
            disabled={pending}
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
              contact.isOptedIn ? "bg-[#D8E9DD] text-[#3E6B4C]" : "bg-[#E5D5CD] text-[#8A6B5F]"
            }`}
          >
            {contact.isOptedIn ? "Opted in" : "Opted out"}
          </button>
        </td>
        <td className="px-4 py-3">
          <button
            type="button"
            onClick={toggleStatus}
            disabled={pending}
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
              contact.status === "active" ? "bg-[hsl(38_18%_92%)] text-[#8A8072]" : "bg-[#F6D8D4] text-[#B84A45]"
            }`}
          >
            {contact.status === "active" ? "Active" : "Suppressed"}
          </button>
        </td>
      </tr>
      {expanded && (
        <tr>
          <td colSpan={6} className="bg-[hsl(38_30%_97%)] px-4 py-3">
            {!loaded ? (
              <p className="text-xs text-[#8A8072]">Loading…</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8A8072]">Consent history</p>
                  {events.length === 0 ? (
                    <p className="mt-1 text-xs text-[#8A8072]">No consent changes recorded.</p>
                  ) : (
                    <ul className="mt-1 space-y-1">
                      {events.map((e) => (
                        <li key={e.id} className="text-xs text-[#4A4235]">
                          {e.type === "opted_in" ? "Opted in" : "Opted out"} — {DATE_LONG.format(new Date(e.createdAt))}
                          {e.source ? ` (${e.source})` : ""}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8A8072]">Guest history (leads)</p>
                  {leads.length === 0 ? (
                    <p className="mt-1 text-xs text-[#8A8072]">No enquiries on record.</p>
                  ) : (
                    <ul className="mt-1 space-y-1">
                      {leads.map((l) => (
                        <li key={l.id} className="text-xs text-[#4A4235]">
                          <a href={`/admin/queries/${l.id}`} className="hover:underline">
                            {l.leadNumber}
                          </a>{" "}
                          — {l.status} · {DATE_LONG.format(new Date(l.createdAt))}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
