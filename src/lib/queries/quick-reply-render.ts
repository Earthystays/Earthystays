/**
 * Quick Replies — pure placeholder rendering + labels (Milestone 3, spec
 * Module Six). Split from quick-replies.ts (which touches the database) so
 * this is safe to import directly from client components.
 */
import { QUICK_REPLY_CATEGORIES } from "./validation";

export type QuickReplyCategory = (typeof QUICK_REPLY_CATEGORIES)[number];

export const QUICK_REPLY_CATEGORY_LABEL: Record<QuickReplyCategory, string> = {
  greetings: "Greetings",
  property_sharing: "Property sharing",
  price_sharing: "Price sharing",
  follow_up: "Follow-up",
  booking_confirmation: "Booking confirmation",
  payment: "Payment",
  cancellation: "Cancellation",
  pet_policy: "Pet policy",
  beachfront: "Beachfront enquiries",
  minimum_nights: "Minimum nights",
  availability: "Availability",
  gst: "GST",
  general: "General information",
};

export type ReplyTemplateVars = {
  guestName?: string;
  checkIn?: string | null;
  checkOut?: string | null;
  numberOfGuests?: number;
  propertyName?: string;
  price?: string;
};

/**
 * Pure placeholder substitution. A variable with no value is left as the
 * literal placeholder text (never silently blanked) so staff notice it
 * before sending — matches the spec's "preview the final text before
 * copying" requirement.
 */
export function renderReplyTemplate(body: string, vars: ReplyTemplateVars): string {
  const map: Record<string, string | undefined> = {
    "{guest_name}": vars.guestName,
    "{check_in}": vars.checkIn ?? undefined,
    "{check_out}": vars.checkOut ?? undefined,
    "{property_name}": vars.propertyName,
    "{price}": vars.price,
    "{number_of_guests}": vars.numberOfGuests != null ? String(vars.numberOfGuests) : undefined,
  };
  let out = body;
  for (const [placeholder, value] of Object.entries(map)) {
    if (value !== undefined) out = out.split(placeholder).join(value);
  }
  return out;
}
