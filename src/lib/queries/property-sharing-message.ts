/**
 * Property-sharing message builder — split out of property-matching.ts so it
 * can be imported directly into a client component (the Share-with-Guest
 * column needs to recompute this live, with no server round-trip). Pure,
 * no DB/network/fs — property-matching.ts pulls in server-only modules
 * (villa data reads, the Availability Desk HTTP client) that a client
 * bundle can't include, so this file must only ever import types from it.
 */
import type { LeadRow } from "@/db/schema";
import type { PropertyMatch } from "./property-matching";
// Type-only import — elided at compile time, so none of availability-desk.ts's
// server-only HTTP/secret-handling code ever reaches this client-safe file.
import type { AvailabilitySearchResult } from "@/lib/data/availability-desk";

const SHARE_DATE_FMT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });

function formatMoney(rupees: number): string {
  return `₹${Math.round(rupees).toLocaleString("en-IN")}`;
}

/** "15 Jan 2027 – 18 Jan 2027 (3 nights) · 4 guests" — echoes the guest's
 *  own stated dates/party size back to them so the message is self-
 *  contained (no need to scroll up their own conversation to recall what
 *  they're being quoted for), and null when there's nothing to say. */
function buildStaySummaryLine(lead: LeadRow): string | null {
  const guests = (lead.adultsCount ?? 0) + (lead.childrenCount ?? 0);
  const guestsPart = guests > 0 ? `${guests} guest${guests === 1 ? "" : "s"}` : null;

  if (!lead.checkIn || !lead.checkOut) {
    return guestsPart ? `Your stay: flexible dates · ${guestsPart}` : null;
  }
  const nights = Math.max(
    0,
    Math.round((new Date(lead.checkOut).getTime() - new Date(lead.checkIn).getTime()) / 86400000),
  );
  const dates = `${SHARE_DATE_FMT.format(new Date(lead.checkIn))} – ${SHARE_DATE_FMT.format(new Date(lead.checkOut))}`;
  const nightsPart = `${nights} night${nights === 1 ? "" : "s"}`;
  return `Your stay: ${dates} (${nightsPart})${guestsPart ? ` · ${guestsPart}` : ""}`;
}

/** Never invents a price or an availability status: uses live data when
 *  verified, otherwise says plainly that it still needs checking.
 *  `overrideNightlyRupees` is a staff-entered quote — e.g. a negotiated or
 *  marked-up rate that's deliberately different from both the website's
 *  list price and the Airbnb-sourced live price — and always wins over
 *  both when present, since it's the number staff actually chose to send. */
function buildPriceAndAvailabilityLine(p: PropertyMatch, overrideNightlyRupees?: number): string {
  if (overrideNightlyRupees != null) {
    const status = p.liveVerified
      ? p.liveStatus === "available"
        ? " — available for your dates"
        : " — please check availability for your dates"
      : "";
    return `${formatMoney(overrideNightlyRupees)}/night${status}`;
  }
  if (!p.liveVerified) {
    return `from ${formatMoney(p.listPricePerNight)}/night — confirming live availability for your dates`;
  }
  if (p.liveNightlyPrice == null) {
    return "price pending — please check availability for your dates";
  }
  const total = p.liveTotalPrice != null ? ` (${formatMoney(p.liveTotalPrice)} total)` : "";
  const status = p.liveStatus === "available" ? "available for your dates" : "please check availability for your dates";
  return `${formatMoney(p.liveNightlyPrice)}/night${total} — ${status}`;
}

/** Consolidated, guest-facing property-sharing message — deliberately plain
 *  text (WhatsApp/Instagram paste target), but laid out with consistent
 *  indentation per field so it reads cleanly regardless of channel.
 *  `customNote` is a staff-chosen Quick Reply (already rendered with its own
 *  placeholders) dropped in right after the stay summary — an optional,
 *  personalized opening before the structured property list. `priceOverrides`
 *  (keyed by property slug) lets staff quote their own per-night rate
 *  instead of the website's list price or the Airbnb-sourced live price —
 *  for whenever what's actually offered to this guest differs from both. */
export function buildPropertySharingMessage(
  lead: LeadRow,
  selected: PropertyMatch[],
  opts?: { customNote?: string; priceOverrides?: Record<string, number> },
): string {
  const lines: string[] = [];
  lines.push(`Hi ${lead.guestName}!`);
  lines.push("");

  const stayLine = buildStaySummaryLine(lead);
  if (stayLine) {
    lines.push(stayLine);
    lines.push("");
  }

  if (opts?.customNote) {
    lines.push(opts.customNote);
    lines.push("");
  }

  lines.push(
    `Here ${selected.length === 1 ? "is" : "are"} ${selected.length} ${selected.length === 1 ? "option" : "options"} matching your requirements:`,
  );
  lines.push("");

  selected.forEach((p, i) => {
    const place = [p.city, p.state].filter(Boolean).join(", ");
    lines.push(`${i + 1}. ${p.name}${place ? ` — ${place}` : ""}`);
    lines.push(`   ${p.bedrooms} BHK · up to ${p.maxGuests} guests${p.hasPrivatePool ? " · private pool" : ""}`);
    lines.push(`   ${buildPriceAndAvailabilityLine(p, opts?.priceOverrides?.[p.slug])}`);
    lines.push(`   View & check availability: https://earthystays.com${p.propertyUrl}`);
    if (p.brochureUrl) lines.push(`   Property brochure (PDF): https://earthystays.com${p.brochureUrl}`);
    if (i < selected.length - 1) lines.push("");
  });

  lines.push("");
  lines.push("Let me know which one you'd like, or if you'd like to see more options!");
  return lines.join("\n");
}

/** Same message shape as buildPropertySharingMessage, but for a selection
 *  from the Desk-wide Availability search (AvailabilitySearchResult) rather
 *  than the site's own villa candidates. Always links to the earthystays.com
 *  page — never the raw Airbnb/Elivaas listing (staff explicitly asked that
 *  guests only ever see the site link) — so callers should only pass a
 *  selection that actually has a `websiteUrl`; the UI gates selection on
 *  that for exactly this reason. `displayName` is the site's own public
 *  villa name — the Desk's own `property.name` is internal/host-facing and
 *  must never reach a guest (flagged directly); only `property.code` is
 *  shown alongside it, since that's the same code used on both sides.
 *  Keyed by property id (not a site slug, which may not exist) for price
 *  overrides. */
export function buildAvailabilityShareMessage(
  lead: LeadRow,
  selected: { result: AvailabilitySearchResult; websiteUrl: string; displayName: string; brochureUrl?: string }[],
  opts?: { customNote?: string; priceOverrides?: Record<string, number> },
): string {
  const lines: string[] = [];
  lines.push(`Hi ${lead.guestName}!`);
  lines.push("");

  const stayLine = buildStaySummaryLine(lead);
  if (stayLine) {
    lines.push(stayLine);
    lines.push("");
  }

  if (opts?.customNote) {
    lines.push(opts.customNote);
    lines.push("");
  }

  // No "here are N options" framing and no numbered list — this is always a
  // single property now (staff asked for one-at-a-time sharing), so that
  // scaffolding was just leftover noise. Structured emoji fields (name,
  // location, type, price, availability, links) directly mirror a
  // competitor's card-style message staff pointed to as the standard to
  // match, minus the interactive Book Now/More Details buttons — those are
  // WhatsApp Business API template buttons, a different send mechanism
  // entirely from this plain pre-filled wa.me text, and staff said they
  // don't need them anyway.
  selected.forEach(({ result: r, websiteUrl, displayName, brochureUrl }, i) => {
    const p = r.property;
    const override = opts?.priceOverrides?.[String(p.id)];

    lines.push(`🏡 *${displayName}* (${p.code})`);
    if (p.location) lines.push(`📍 ${p.location}`);
    lines.push(`🛏️ ${p.property_type} · up to ${p.max_guests} guests`);

    if (override != null) {
      lines.push(`💰 *${formatMoney(override)}/night*`);
    } else if (r.nightlyPrice != null) {
      const total = r.totalPrice != null ? ` (${formatMoney(r.totalPrice)} total)` : "";
      lines.push(`💰 *${formatMoney(r.nightlyPrice)}/night*${total}`);
    }
    if (override != null || r.nightlyPrice != null) {
      lines.push(r.status === "available" ? "✅ Available for your dates" : "☑️ Please check availability for your dates");
    } else {
      lines.push("☑️ Price pending — please check availability for your dates");
    }
    // A custom quote is, by definition, a price only this guest sees — the
    // website keeps showing its own live/list price regardless, which reads
    // as a bait-and-switch if the guest checks it without this context
    // (flagged directly: guests were getting confused and not booking
    // because of exactly this mismatch).
    if (override != null) {
      lines.push("ℹ️ This is your rate — the website shows our standard price, which doesn't apply to you.");
    }

    lines.push(`🔗 https://earthystays.com${websiteUrl}`);
    if (brochureUrl) lines.push(`📄 Brochure (PDF): https://earthystays.com${brochureUrl}`);

    if (i < selected.length - 1) {
      lines.push("");
      lines.push("—");
      lines.push("");
    }
  });

  lines.push("");
  lines.push("Let me know if you'd like to go ahead, or if you'd like to see other options!");
  return lines.join("\n");
}
