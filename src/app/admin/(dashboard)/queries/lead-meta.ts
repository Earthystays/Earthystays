/**
 * Display metadata for lead status/channel — shared between the server page
 * and the client status control. Mirrors the pill/dot pattern already used
 * by the legacy Inquiries module (src/app/admin/(dashboard)/inquiries/page.tsx).
 */
import { LEAD_STATUSES, LEAD_CHANNELS } from "@/lib/queries/validation";

export type LeadStatus = (typeof LEAD_STATUSES)[number];
export type LeadChannel = (typeof LEAD_CHANNELS)[number];

export const STATUS_ORDER: LeadStatus[] = [...LEAD_STATUSES];

export const STATUS_LABEL: Record<LeadStatus, string> = {
  NEW: "New",
  IN_PROGRESS: "In Progress",
  PROPERTY_SHARED: "Property Shared",
  PRICE_SHARED: "Price Shared",
  FOLLOW_UP: "Follow-up",
  BOOKED: "Booked",
  LOST: "Lost",
};

export const STATUS_DOT: Record<LeadStatus, string> = {
  NEW: "bg-[#B84A45]",
  IN_PROGRESS: "bg-[#B36B1E]",
  PROPERTY_SHARED: "bg-[#6B5091]",
  PRICE_SHARED: "bg-[#8E6B45]",
  FOLLOW_UP: "bg-[#D9855A]",
  BOOKED: "bg-[#3E6B4C]",
  LOST: "bg-[#8A6B5F]",
};

export const STATUS_PILL: Record<LeadStatus, string> = {
  NEW: "bg-[#F6D8D4] text-[#B84A45]",
  IN_PROGRESS: "bg-[#F5E3CC] text-[#B36B1E]",
  PROPERTY_SHARED: "bg-[#EDE5F7] text-[#6B5091]",
  PRICE_SHARED: "bg-[#F0E6D4] text-[#8E6B45]",
  FOLLOW_UP: "bg-[#F9DAC8] text-[#D9855A]",
  BOOKED: "bg-[#D8E9DD] text-[#3E6B4C]",
  LOST: "bg-[#E5D5CD] text-[#8A6B5F]",
};

export const CHANNEL_LABEL: Record<LeadChannel, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  website: "Website",
  phone_call: "Phone Call",
  other: "Other",
};

export const CHANNELS: LeadChannel[] = [...LEAD_CHANNELS];
