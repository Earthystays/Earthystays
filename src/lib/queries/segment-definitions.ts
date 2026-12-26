/**
 * Audience segment catalogue + pure predicates — Milestone 4, spec Module
 * Eight/Nine. Split from segments.ts (which touches the database via
 * resolveSegment()) so this is safe to import directly from client
 * components (e.g. the campaign-creation form's segment picker).
 */
import type { LeadRow, MarketingContactRow } from "@/db/schema";

export const SEGMENT_DEFINITIONS = [
  { key: "previous_guests", label: "Previous guests", description: "Has at least one real booking." },
  { key: "enquired_not_booked", label: "Enquired but didn't book", description: "Has enquired, never booked." },
  { key: "luxury_villa_enquiries", label: "Luxury villa enquiries", description: "Enquired with a high nightly budget." },
  { key: "private_pool_enquiries", label: "Private pool enquiries", description: "Asked for a private pool." },
  { key: "north_goa_enquiries", label: "North Goa enquiries", description: "Preferred location mentions North Goa." },
  { key: "south_goa_enquiries", label: "South Goa enquiries", description: "Preferred location mentions South Goa." },
  { key: "budget_travellers", label: "Budget travellers", description: "Enquired with a modest nightly budget." },
  { key: "family_travellers", label: "Family travellers", description: "Enquired with children in the party." },
  { key: "repeat_customers", label: "Repeat customers", description: "Two or more real bookings." },
  { key: "all_opted_in", label: "All promotional opted-in contacts", description: "Every consenting contact." },
] as const;

export type SegmentKey = (typeof SEGMENT_DEFINITIONS)[number]["key"];

/** ₹30,000/night and up counts as a luxury enquiry; ₹8,000/night and under
 *  counts as budget. Both are a judgment call, documented here rather than
 *  buried — adjust if the business's sense of these bands differs. */
const LUXURY_BUDGET_THRESHOLD_PAISE = 3000000;
const BUDGET_TRAVELLER_THRESHOLD_PAISE = 800000;

export type ContactContext = {
  contact: MarketingContactRow;
  leads: LeadRow[];
  bookingsCount: number;
};

export type CustomFilter = {
  location?: string;
  minBudgetRupees?: number;
  maxBudgetRupees?: number;
  channel?: string;
};

/** Pure — no DB. Unit-testable against fixture contexts. */
export function applySegmentPredicate(key: SegmentKey, ctx: ContactContext): boolean {
  switch (key) {
    case "previous_guests":
      return ctx.bookingsCount > 0;
    case "enquired_not_booked":
      return ctx.leads.length > 0 && ctx.bookingsCount === 0;
    case "luxury_villa_enquiries":
      return ctx.leads.some((l) => (l.budgetPerNightPaise ?? 0) >= LUXURY_BUDGET_THRESHOLD_PAISE);
    case "private_pool_enquiries":
      return ctx.leads.some((l) => l.privatePoolRequired);
    case "north_goa_enquiries":
      return ctx.leads.some((l) => (l.preferredLocation ?? "").toLowerCase().includes("north goa"));
    case "south_goa_enquiries":
      return ctx.leads.some((l) => (l.preferredLocation ?? "").toLowerCase().includes("south goa"));
    case "budget_travellers":
      return ctx.leads.some((l) => l.budgetPerNightPaise != null && l.budgetPerNightPaise <= BUDGET_TRAVELLER_THRESHOLD_PAISE);
    case "family_travellers":
      return ctx.leads.some((l) => (l.childrenCount ?? 0) > 0);
    case "repeat_customers":
      return ctx.bookingsCount >= 2;
    case "all_opted_in":
      return true;
    default:
      return false;
  }
}

/** Pure — no DB. */
export function applyCustomFilter(ctx: ContactContext, filter: CustomFilter): boolean {
  if (filter.location) {
    const q = filter.location.toLowerCase();
    if (!ctx.leads.some((l) => (l.preferredLocation ?? "").toLowerCase().includes(q))) return false;
  }
  if (filter.channel) {
    if (!ctx.leads.some((l) => l.channel === filter.channel)) return false;
  }
  if (filter.minBudgetRupees != null) {
    const minPaise = filter.minBudgetRupees * 100;
    if (!ctx.leads.some((l) => (l.budgetPerNightPaise ?? 0) >= minPaise)) return false;
  }
  if (filter.maxBudgetRupees != null) {
    const maxPaise = filter.maxBudgetRupees * 100;
    if (!ctx.leads.some((l) => l.budgetPerNightPaise != null && l.budgetPerNightPaise <= maxPaise)) return false;
  }
  return true;
}
