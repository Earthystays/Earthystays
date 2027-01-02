"use client";

import { usePathname } from "next/navigation";
import { WhatsAppIcon } from "@/components/icons";
import { trackWhatsAppClick } from "@/lib/track-whatsapp";

const PHONE_E164 = "919728100002";
const WHATSAPP_URL = `https://wa.me/${PHONE_E164}?text=${encodeURIComponent(
  "Hi Earthy Stays — I'd like to enquire about a villa.",
)}`;

export function WhatsAppFloat() {
  const pathname = usePathname();
  // Villa detail pages render a mobile sticky "Enquire" bar (~80px tall) at
  // the very bottom of the screen (see mobile-inquire-bar.tsx) — the float
  // needs to sit above it there. Everywhere else (the homepage included,
  // where this float was overlapping the destination cards right below the
  // hero) it can hug the true bottom edge instead.
  const clearsInquireBar = /^\/villas\/[^/]+\/?$/.test(pathname ?? "");

  return (
    <a
      href={WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackWhatsAppClick("float")}
      aria-label="Chat with Earthy Stays on WhatsApp"
      className={`group fixed left-4 z-50 flex h-[54px] w-[54px] items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg ring-4 ring-emerald-500/20 transition-all hover:scale-105 hover:bg-emerald-600 hover:ring-emerald-500/30 lg:bottom-6 lg:left-6 lg:h-14 lg:w-14 ${
        clearsInquireBar
          ? "bottom-24"
          : "bottom-[max(1rem,env(safe-area-inset-bottom))]"
      }`}
    >
      <WhatsAppIcon className="h-6 w-6 lg:h-7 lg:w-7" />
      <span className="sr-only">Chat on WhatsApp</span>
    </a>
  );
}
