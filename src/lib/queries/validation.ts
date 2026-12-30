import { z } from "zod";

/** Mirrors the leadChannel/leadStatus Postgres enums in src/db/schema/enums.ts. */
export const LEAD_CHANNELS = ["whatsapp", "instagram", "website", "phone_call", "other"] as const;
export const LEAD_STATUSES = [
  "NEW",
  "IN_PROGRESS",
  "PROPERTY_SHARED",
  "PRICE_SHARED",
  "FOLLOW_UP",
  "BOOKED",
  "LOST",
] as const;
export const PROPERTY_TYPES = ["villa", "apartment", "hotel", "hostel"] as const;

export const createLeadSchema = z.object({
  guestName: z.string().trim().min(2, "Name is too short"),
  phone: z.string().trim().min(7, "Phone number is too short"),
  email: z.string().trim().email().optional().or(z.literal("")),
  channel: z.enum(LEAD_CHANNELS),
  communicationAccountId: z.string().uuid().optional(),
  checkIn: z.string().optional(),
  checkOut: z.string().optional(),
  adultsCount: z.coerce.number().int().min(0).max(40).optional(),
  childrenCount: z.coerce.number().int().min(0).max(40).optional(),
  budgetPerNightRupees: z.coerce.number().min(0).optional(),
  preferredLocation: z.string().trim().optional(),
  propertyType: z.enum(PROPERTY_TYPES).optional(),
  bedrooms: z.coerce.number().int().min(0).max(30).optional(),
  privatePoolRequired: z.coerce.boolean().optional(),
  petFriendly: z.coerce.boolean().optional(),
  specialRequirements: z.string().trim().optional(),
  assignedStaffId: z.string().uuid().optional(),
  internalNotes: z.string().trim().optional(),
});
export type CreateLeadInput = z.infer<typeof createLeadSchema>;

/** Reservation Productivity — lets staff correct a lead's own stated
 *  requirements after creation (e.g. guest count or budget changed
 *  mid-conversation), so a re-matched property list reflects reality.
 *  Same field constraints as createLeadSchema's optional fields. */
export const updateLeadCriteriaSchema = z.object({
  id: z.string().uuid(),
  checkIn: z.string().optional(),
  checkOut: z.string().optional(),
  preferredLocation: z.string().trim().optional(),
  propertyType: z.enum(PROPERTY_TYPES).optional(),
  budgetPerNightRupees: z.coerce.number().min(0).optional(),
  bedrooms: z.coerce.number().int().min(0).max(30).optional(),
  privatePoolRequired: z.coerce.boolean().optional(),
  petFriendly: z.coerce.boolean().optional(),
  adultsCount: z.coerce.number().int().min(0).max(40).optional(),
  childrenCount: z.coerce.number().int().min(0).max(40).optional(),
});
export type UpdateLeadCriteriaInput = z.infer<typeof updateLeadCriteriaSchema>;

export const updateLeadStatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(LEAD_STATUSES),
  note: z.string().trim().optional(),
});

export const createStaffSchema = z.object({
  name: z.string().trim().min(2, "Name is too short"),
  email: z.string().trim().email().optional().or(z.literal("")),
});

export const createCommunicationAccountSchema = z.object({
  name: z.string().trim().min(2, "Name is too short"),
  kind: z.enum(["whatsapp", "instagram"]),
  displayIdentifier: z.string().trim().optional(),
  responsibleStaffId: z.string().uuid().optional(),
  notes: z.string().trim().optional(),
  /** WhatsApp Integration pilot — Meta's "Phone Number ID", pasted in once
   *  by whoever does the Meta-side setup. Never required. */
  cloudApiPhoneNumberId: z.string().trim().optional(),
});

/** Milestone 2 — conversation/activity timeline entries. Mirrors the
 *  conversation-entry subset of leadActivityType in src/db/schema/enums.ts. */
export const TIMELINE_ENTRY_TYPES = [
  "incoming_message",
  "outgoing_message",
  "note",
  "property_shared",
  "price_shared",
  "follow_up_logged",
] as const;

export const TIMELINE_ENTRY_LABEL: Record<(typeof TIMELINE_ENTRY_TYPES)[number], string> = {
  incoming_message: "Incoming message",
  outgoing_message: "Outgoing message",
  note: "Internal note",
  property_shared: "Property shared",
  price_shared: "Price shared",
  follow_up_logged: "Follow-up logged",
};

export const addTimelineEntrySchema = z.object({
  leadId: z.string().uuid(),
  type: z.enum(TIMELINE_ENTRY_TYPES),
  body: z.string().trim().optional(),
  channel: z.enum(LEAD_CHANNELS).optional(),
  communicationAccountId: z.string().uuid().optional(),
  staffId: z.string().uuid().optional(),
  attachmentUrl: z.string().trim().url().optional().or(z.literal("")),
});

export const createFollowUpSchema = z.object({
  leadId: z.string().uuid(),
  dueAt: z.string().min(1, "Choose a date"),
  note: z.string().trim().optional(),
  assignedStaffId: z.string().uuid().optional(),
});

export const rescheduleFollowUpSchema = z.object({
  id: z.string().uuid(),
  dueAt: z.string().min(1, "Choose a date"),
});

/** Milestone 3 — Property Matching & AI Assistance. */
export const previewShareMessageSchema = z.object({
  leadId: z.string().uuid(),
  slugs: z.array(z.string()).min(1, "Select at least one property").max(7, "Share at most 7 properties"),
  /** Pre-rendered Quick Reply text staff chose to open the message with —
   *  inserted as-is, right after the stay summary. */
  customNote: z.string().trim().optional(),
  /** Staff's own per-night quote for a property, keyed by slug — overrides
   *  both the website list price and the live Airbnb price in the message. */
  priceOverrides: z.record(z.string(), z.coerce.number().min(0)).optional(),
});

export const shareSelectedPropertiesSchema = previewShareMessageSchema.extend({
  /** The (possibly staff-edited) text from the preview step. When present,
   *  this exact text is what gets logged/copied — never silently
   *  regenerated out from under an edit staff already made. */
  message: z.string().trim().min(1).optional(),
  /** Set only when staff used "Open in WhatsApp" — lets the logged timeline
   *  entry distinguish that from "Copy & log instead" (any other channel),
   *  reusing the existing lead_channel enum rather than a new column. */
  channel: z.enum(LEAD_CHANNELS).optional(),
});

/** Logs a share built from the Desk-wide Availability search (not the site's
 *  own villa candidates) — those results have no stable site slug to
 *  re-validate server-side the way shareSelectedPropertiesSchema's flow
 *  does, so this just logs the already-composed, staff-reviewed message
 *  verbatim. `message` is required (there's no server-side recompute path
 *  for this one, unlike the site-villa flow). */
export const shareAvailabilitySelectionSchema = z.object({
  leadId: z.string().uuid(),
  message: z.string().trim().min(1),
  propertyCount: z.number().int().min(1),
  channel: z.enum(LEAD_CHANNELS).optional(),
});

export const AI_PROMPT_TEMPLATES = [
  "draft_reply",
  "identify_missing_info",
  "handle_price_objection",
  "handle_location_objection",
  "pet_friendly_reply",
  "explain_booking_terms",
  "suggest_next_action",
  "draft_follow_up",
] as const;

export const createAiDraftSchema = z.object({
  leadId: z.string().uuid(),
  template: z.enum(AI_PROMPT_TEMPLATES),
  promptText: z.string().min(1),
  draftText: z.string().trim().optional(),
});

export const AI_DRAFT_STATUSES = ["DRAFT", "APPROVED", "COPIED", "SENT_MANUALLY", "REJECTED"] as const;

export const updateAiDraftStatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(AI_DRAFT_STATUSES),
  editedText: z.string().trim().optional(),
});

export const QUICK_REPLY_CATEGORIES = [
  "greetings",
  "property_sharing",
  "price_sharing",
  "follow_up",
  "booking_confirmation",
  "payment",
  "cancellation",
  "pet_policy",
  "beachfront",
  "minimum_nights",
  "availability",
  "gst",
  "general",
] as const;

export const createSavedReplySchema = z.object({
  category: z.enum(QUICK_REPLY_CATEGORIES),
  title: z.string().trim().min(2, "Title is too short"),
  body: z.string().trim().min(1, "Body can't be empty"),
});

export const updateSavedReplySchema = z.object({
  id: z.string().uuid(),
  category: z.enum(QUICK_REPLY_CATEGORIES).optional(),
  title: z.string().trim().min(2).optional(),
  body: z.string().trim().min(1).optional(),
});

/** Milestone 4 — Marketing Contacts & Broadcast Manager. */
export const CONTACT_STATUSES = ["active", "suppressed"] as const;

export const createContactSchema = z.object({
  name: z.string().trim().min(2, "Name is too short"),
  phone: z.string().trim().min(7, "Phone number is too short"),
  email: z.string().trim().email().optional().or(z.literal("")),
  firstSeenSource: z.enum(LEAD_CHANNELS).optional(),
});

export const setContactConsentSchema = z.object({
  id: z.string().uuid(),
  isOptedIn: z.boolean(),
  source: z.string().trim().optional(),
  note: z.string().trim().optional(),
});

export const setContactStatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(CONTACT_STATUSES),
});

export const CAMPAIGN_CHANNELS = ["whatsapp", "instagram"] as const;

const customFilterSchema = z.object({
  location: z.string().trim().optional(),
  minBudgetRupees: z.coerce.number().min(0).optional(),
  maxBudgetRupees: z.coerce.number().min(0).optional(),
  channel: z.enum(LEAD_CHANNELS).optional(),
});

export const createCampaignSchema = z.object({
  name: z.string().trim().min(2, "Name is too short"),
  objective: z.string().trim().optional(),
  channel: z.enum(CAMPAIGN_CHANNELS),
  sendingAccountId: z.string().uuid().optional(),
  audienceSegmentKey: z.string().min(1),
  customFilterJson: customFilterSchema.optional(),
  message: z.string().trim().min(1, "Message can't be empty"),
  imageUrl: z.string().trim().url().optional().or(z.literal("")),
  ctaText: z.string().trim().optional(),
  ctaUrl: z.string().trim().url().optional().or(z.literal("")),
  scheduledDate: z.string().optional(),
  internalNotes: z.string().trim().optional(),
});

export const updateCampaignSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).optional(),
  objective: z.string().trim().optional(),
  sendingAccountId: z.string().uuid().optional(),
  audienceSegmentKey: z.string().min(1).optional(),
  customFilterJson: customFilterSchema.optional(),
  message: z.string().trim().min(1).optional(),
  imageUrl: z.string().trim().url().optional().or(z.literal("")),
  ctaText: z.string().trim().optional(),
  ctaUrl: z.string().trim().url().optional().or(z.literal("")),
  scheduledDate: z.string().optional(),
  internalNotes: z.string().trim().optional(),
});

export const recordCampaignResultsSchema = z.object({
  id: z.string().uuid(),
  responses: z.coerce.number().int().min(0).optional(),
  bookings: z.coerce.number().int().min(0).optional(),
  revenueRupees: z.coerce.number().min(0).optional(),
});
