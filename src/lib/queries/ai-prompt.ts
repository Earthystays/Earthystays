/**
 * AI Reply Assistant — pure prompt-building (Milestone 3, spec Module Five).
 *
 * Deliberately split from ai-drafts.ts (which touches the database): this
 * file has zero DB/network imports so it's safe to import directly from
 * client components (the lead detail page already has the lead + matches as
 * props, so prompt text can be generated instantly, client-side, with no
 * round trip). This app never calls Claude itself — staff copy the output
 * of buildPrompt() into Claude manually and paste the reply back in.
 */
import type { LeadRow } from "@/db/schema";
import { AI_PROMPT_TEMPLATES } from "./validation";
import type { PropertyMatch } from "./property-matching";

export type AiPromptTemplate = (typeof AI_PROMPT_TEMPLATES)[number];

export const PROMPT_TEMPLATE_LABEL: Record<AiPromptTemplate, string> = {
  draft_reply: "Draft a reply",
  identify_missing_info: "Identify missing information",
  handle_price_objection: "Handle a price objection",
  handle_location_objection: "Handle a location objection",
  pet_friendly_reply: "Answer a pet-friendly question",
  explain_booking_terms: "Explain booking terms",
  suggest_next_action: "Suggest the next sales action",
  draft_follow_up: "Draft a follow-up message",
};

const TASK_INSTRUCTIONS: Record<AiPromptTemplate, string> = {
  draft_reply:
    "Task: Draft a warm, concise WhatsApp reply introducing the matching properties below to the guest. Ask which one they'd like, or if they'd like more options.",
  identify_missing_info:
    "Task: Review the guest requirements below and list exactly what information is still missing before we can confidently recommend a property (e.g. exact dates, guest count, budget, location preference).",
  handle_price_objection:
    "Task: The guest has pushed back on price. Draft a reply that acknowledges their concern, explains the value, and offers one reasonable alternative (a different property, dates, or a note that rates are negotiable) — without inventing a discount we haven't actually agreed to.",
  handle_location_objection:
    "Task: The guest isn't sure about the location we proposed. Draft a reply addressing their concern and, if relevant, suggest 1-2 alternative locations from the matching properties below.",
  pet_friendly_reply:
    "Task: The guest asked about bringing a pet. Draft a reply. If none of the matched properties below are confirmed pet-friendly, say so plainly rather than guessing, and offer to check with the specific property.",
  explain_booking_terms:
    "Task: Draft a reply explaining our booking terms in guest-friendly language (payment, cancellation policy, check-in/out) based on the lead's requirements below. Do not invent specific policy numbers — note where the exact terms should be confirmed per-property.",
  suggest_next_action:
    "Task: Based on everything below, suggest the single best next action for the reservations team to take with this lead right now, and why.",
  draft_follow_up:
    "Task: Draft a brief, friendly follow-up message to re-engage this guest, referencing their original requirements below.",
};

function formatRequirements(lead: LeadRow): string {
  const lines = [
    `Guest name: ${lead.guestName}`,
    `Channel: ${lead.channel}`,
    lead.checkIn && lead.checkOut ? `Dates: ${lead.checkIn} to ${lead.checkOut}` : "Dates: not specified",
    lead.adultsCount || lead.childrenCount
      ? `Guests: ${lead.adultsCount ?? 0} adults, ${lead.childrenCount ?? 0} children`
      : "Guests: not specified",
    lead.preferredLocation ? `Preferred location: ${lead.preferredLocation}` : null,
    lead.propertyType ? `Property type: ${lead.propertyType}` : null,
    lead.bedrooms ? `Minimum bedrooms: ${lead.bedrooms}` : null,
    lead.privatePoolRequired ? "Private pool required: yes" : null,
    lead.petFriendly ? "Pet-friendly required: yes" : null,
    lead.budgetPerNightPaise != null
      ? `Budget: around ₹${Math.round(lead.budgetPerNightPaise / 100).toLocaleString("en-IN")}/night`
      : null,
    lead.specialRequirements ? `Special requirements: ${lead.specialRequirements}` : null,
  ].filter(Boolean);
  return lines.join("\n");
}

function formatMatches(matches: PropertyMatch[]): string {
  if (matches.length === 0) return "(no matching properties selected)";
  return matches
    .map((m) => {
      const price = m.liveVerified
        ? m.liveNightlyPrice != null
          ? `₹${Math.round(m.liveNightlyPrice).toLocaleString("en-IN")}/night (live, ${m.liveStatus})`
          : "price pending"
        : `from ₹${Math.round(m.listPricePerNight).toLocaleString("en-IN")}/night (list price, availability not yet verified)`;
      return `- ${m.name} (${m.bedrooms} BHK, up to ${m.maxGuests} guests${m.hasPrivatePool ? ", private pool" : ""}) — ${price}`;
    })
    .join("\n");
}

/** Pure — builds the full copyable prompt block. No network call. */
export function buildPrompt(template: AiPromptTemplate, lead: LeadRow, matches: PropertyMatch[] = []): string {
  return [
    "You are a reservations assistant for Earthy Stays, a villa/apartment rental company in India.",
    "Never invent availability, pricing, or policy details beyond what's given below — if something is missing, say so.",
    "",
    "Guest requirements:",
    formatRequirements(lead),
    "",
    "Matching properties:",
    formatMatches(matches),
    "",
    TASK_INSTRUCTIONS[template],
  ].join("\n");
}
