"use client";

import { WhatsAppIcon } from "@/components/icons";
import { trackWhatsAppClick } from "@/lib/track-whatsapp";
import { CHRISTMAS_THEME_ENABLED } from "@/lib/christmas-theme";

const PHONE_E164 = "919657100004";
const WHATSAPP_URL = `https://wa.me/${PHONE_E164}?text=${encodeURIComponent(
  "Hi Earthy Stays — I'd like to enquire about a villa.",
)}`;

export function WhatsAppFloat() {
  return (
    <a
      href={WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackWhatsAppClick("float")}
      aria-label="Chat with Earthy Stays on WhatsApp"
      className={`group fixed bottom-24 left-4 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg ring-4 ring-emerald-500/20 transition-all hover:scale-105 hover:bg-emerald-600 hover:ring-emerald-500/30 lg:h-14 lg:w-14 lg:left-6 ${
        // Nudged up on desktop only while the Christmas theme is on, so the
        // peeking-Santa decoration has the corner to itself underneath.
        CHRISTMAS_THEME_ENABLED ? "lg:bottom-[110px]" : "lg:bottom-6"
      }`}
    >
      <WhatsAppIcon className="h-6 w-6 lg:h-7 lg:w-7" />
      <span className="sr-only">Chat on WhatsApp</span>
    </a>
  );
}
