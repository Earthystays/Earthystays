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
  const isHome = pathname === "/";

  // On short viewports (roughly iPhone SE and shorter — below the ~762px
  // mark where the homepage hero's height stops being clamped to its
  // min-h-[320px] floor, see hero-slider.tsx), the homepage has zero spare
  // vertical room below the hero: search bar, "Locations" heading and the
  // destination-card row run back-to-back all the way to the fold, so a
  // bottom-anchored float always lands on one of them (reproduced at
  // 375x667). The hero itself still has room — its own bottom ~64px is
  // clear of the centered slide content on every current slide (none carry
  // a subtitle) — so on short screens .whatsapp-float-home-short (global.css)
  // pins the float there instead, 4px above the hero's fixed 320px floor,
  // rather than near the screen's bottom edge. A future slide with a taller
  // subtitle could eat into that margin; recheck that offset if one is ever
  // added to data/banners.json.

  return (
    <a
      href={WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackWhatsAppClick("float")}
      aria-label="Chat with Earthy Stays on WhatsApp"
      className={`group fixed left-4 z-50 flex h-[54px] w-[54px] items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg ring-4 ring-emerald-500/20 transition-all hover:scale-105 hover:bg-emerald-600 hover:ring-emerald-500/30 lg:bottom-6 lg:left-6 lg:h-14 lg:w-14 ${
        clearsInquireBar ? "bottom-24" : "bottom-[max(1rem,env(safe-area-inset-bottom))]"
      } ${isHome ? "whatsapp-float-home-short" : ""}`}
    >
      <WhatsAppIcon className="h-6 w-6 lg:h-7 lg:w-7" />
      <span className="sr-only">Chat on WhatsApp</span>
    </a>
  );
}
