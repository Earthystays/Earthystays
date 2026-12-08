"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { WhatsAppFloat } from "@/components/whatsapp-float";
import type { CityIndexState } from "@/lib/data/villas";
import { CHRISTMAS_THEME_ENABLED, CHRISTMAS_BANNER_TEXT } from "@/lib/christmas-theme";
import { ChristmasBanner } from "@/components/christmas/christmas-banner";
import { FallingSnow } from "@/components/christmas/falling-snow";
import { PeekingSanta } from "@/components/christmas/peeking-santa";

export function SiteChrome({
  children,
  user,
  villaStates,
  apartmentStates,
  showHotels = false,
  showHostels = false,
}: {
  children: ReactNode;
  user: { name: string; email: string; isHost?: boolean } | null;
  villaStates: CityIndexState[];
  apartmentStates: CityIndexState[];
  showHotels?: boolean;
  showHostels?: boolean;
}) {
  const path = usePathname();
  // Admin and host dashboards bring their own chrome — no public
  // header/footer/WhatsApp float there.
  // NB: use "/host/" (with trailing slash) + exact "/host" so this doesn't
  // also match the public "/hostels" section, which needs the normal chrome.
  const isDashboard =
    path === "/admin" ||
    path?.startsWith("/admin/") ||
    path === "/host" ||
    path?.startsWith("/host/");

  if (isDashboard) {
    return <div className="flex-1">{children}</div>;
  }

  // On the home page, the header overlays the hero (transparent at top,
  // solid once you've scrolled past the hero). Other pages get a normal opaque header.
  const isHome = path === "/";

  return (
    <>
      {/* Skip link — WCAG 2.4.1. The header carries three nav landmarks, so a
          keyboard user would otherwise tab through all of them on every page.
          Visually hidden until focused. */}
      <a
        href="#main-content"
        className="skip-link"
      >
        Skip to content
      </a>
      {CHRISTMAS_THEME_ENABLED && <ChristmasBanner text={CHRISTMAS_BANNER_TEXT} />}
      <SiteHeader
        user={user}
        transparent={isHome}
        villaStates={villaStates}
        apartmentStates={apartmentStates}
        showHotels={showHotels}
        showHostels={showHostels}
      />
      <main id="main-content" tabIndex={-1} className={`flex-1 ${isHome ? "-mt-20" : ""}`}>
        {children}
      </main>
      <SiteFooter />
      <WhatsAppFloat />
      {CHRISTMAS_THEME_ENABLED && (
        <>
          <FallingSnow className="z-[35]" />
          <PeekingSanta className="pointer-events-none fixed z-20 h-24 w-24 bottom-[-22px] left-[-22px] drop-shadow-md lg:h-[120px] lg:w-[120px] lg:bottom-[-30px] lg:left-[-30px]" />
        </>
      )}
    </>
  );
}
