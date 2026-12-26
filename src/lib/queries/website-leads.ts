/**
 * Website Enquiry Integration (Milestone 5, spec Module Ten).
 *
 * Hooks the NEW `leads` table into the EXISTING public enquiry pipeline
 * (src/app/api/inquiries/route.ts) without touching a single line of it —
 * same best-effort, never-throws idiom as upsertContactFromLead() in
 * contacts.ts. The legacy JSON inquiries.json flow, its notifications, and
 * its guest-facing response are completely unaffected either way.
 *
 * Scope: only guest-facing enquiry kinds ("guest"/"callback"/"experience")
 * create a lead. "partner" is a villa owner pitching their property to be
 * listed — a B2B host-acquisition flow, not a travel guest — so it's
 * explicitly excluded; fields like budget/check-in/property-type don't apply
 * to it and forcing it into `leads` would misuse the CRM's own semantics.
 */
import { normalizePhone } from "@/lib/booking/guest-matching";
import { getVillaBySlugWithHidden } from "@/lib/data/villas";
import type { StoredInquiry } from "@/app/api/inquiries/route";
import { createLead, findLeadsByPhone, addLeadTimelineEntry, getDefaultWebsiteLeadStaff } from "./service";

/** A lead in one of these states is still being worked — a repeat
 *  submission from the same guest should land on it, not fork a duplicate. */
const OPEN_STATUSES = new Set(["NEW", "IN_PROGRESS", "PROPERTY_SHARED", "PRICE_SHARED", "FOLLOW_UP"]);
const DEDUP_WINDOW_MS = 24 * 60 * 60 * 1000;

export async function createLeadFromWebsiteInquiry(inquiry: StoredInquiry): Promise<void> {
  if (inquiry.kind === "partner") return; // host-acquisition, not a guest lead

  const phoneNormalized = normalizePhone(inquiry.phone);
  if (!phoneNormalized) return; // unparseable — never guessed at, matches guest-matching.ts convention

  const existingLeads = await findLeadsByPhone(inquiry.phone);
  const recentOpen = existingLeads.find(
    (l) =>
      OPEN_STATUSES.has(l.status) &&
      Date.now() - new Date(l.createdAt).getTime() < DEDUP_WINDOW_MS,
  );
  if (recentOpen) {
    await addLeadTimelineEntry(recentOpen.id, {
      type: "note",
      body: `Guest submitted another website enquiry (ref ${inquiry.id}).`,
    });
    return;
  }

  const villa = inquiry.villa ? getVillaBySlugWithHidden(inquiry.villa) : undefined;
  const defaultStaff = await getDefaultWebsiteLeadStaff();

  await createLead({
    guestName: inquiry.name,
    phone: inquiry.phone,
    email: inquiry.email || undefined,
    channel: "website",
    checkIn: inquiry.checkIn,
    checkOut: inquiry.checkOut,
    adultsCount: inquiry.adults ?? inquiry.guests,
    childrenCount: inquiry.children,
    preferredLocation: villa?.name ?? inquiry.city ?? inquiry.experience,
    propertyType: villa?.type,
    specialRequirements: inquiry.message,
    internalNotes: `Website ${inquiry.kind ?? "guest"} enquiry — ref ${inquiry.id}.`,
    assignedStaffId: defaultStaff?.id,
  });
}
