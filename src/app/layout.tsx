import type { Metadata } from "next";
import { Cormorant_Garamond, Karla, Manrope, Playfair_Display } from "next/font/google";
import "./globals.css";
import { SiteChrome } from "@/components/site-chrome";
import { Toaster } from "@/components/ui/sonner";
import { AnalyticsScripts } from "@/components/analytics-scripts";
import { HideBrokenImages } from "@/components/hide-broken-images";
import { getCurrentUser } from "@/lib/session";
import { getCityIndex, getHotels, getHostels } from "@/lib/data/villas";
import { getTopCityByState } from "@/lib/data/locations";

const karla = Karla({
  variable: "--font-karla",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

// Playfair Display carries headings. Numeric face is Manrope (see
// --font-numeric in globals.css) — prices, stats, counters, ratings.
const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  display: "swap",
});

// Listing-card design system faces (owner's spec): Cormorant Garamond
// for property names, Manrope for everything else in the card.
//
// Split into one next/font/google call per weight rather than a single call
// with weight: ["500","600","700"] — Turbopack's font resolver in this
// Next.js version throws "next/font/google queries have exactly one entry"
// on a multi-weight array for this font. --font-cormorant-next keeps pointing
// at 600 (the weight actually in use) so nothing downstream needs to change;
// -500/-700 are there for when weight-specific styling is wired up.
const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant-next",
  subsets: ["latin"],
  weight: "600",
  display: "swap",
});
const cormorant500 = Cormorant_Garamond({
  variable: "--font-cormorant-next-500",
  subsets: ["latin"],
  weight: "500",
  display: "swap",
});
const cormorant700 = Cormorant_Garamond({
  variable: "--font-cormorant-next-700",
  subsets: ["latin"],
  weight: "700",
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-manrope-next",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Earthy Stays — Handpicked villa rentals across India",
    template: "%s · Earthy Stays",
  },
  description:
    "Curated villa rentals across India's coastlines, hills, and heritage cities. Private pools, full staff, unforgettable stays.",
  metadataBase: new URL("https://earthystays.com"),
  // Explicit site name so Google's "About this result" card and every
  // social share reads "Earthy Stays" rather than guessing it from the URL —
  // a small disambiguation signal against unrelated namesakes.
  openGraph: {
    siteName: "Earthy Stays",
  },
  verification: {
    // Google Search Console — keeps the site verified for the linked account.
    google: "Lp2wW7n4dcZoA1oLDucvYdM8DC8qbc5RmZyD5htOHX8",
  },
  // Explicit icon links so Google + every browser pick the right size.
  // Google specifically requires a multiple of 48px — these are 48, 96, 192, 512.
  //
  // Filenames carry a "-v2" suffix (favicon redesign, 2026-12-28) rather than
  // reusing icon-48.png etc — Chrome's favicon cache keys on URL, not content,
  // and is known not to reliably re-fetch when the same URL's bytes change
  // (confirmed: clearing history for the site did not pick up the new design).
  // Bump this suffix again if the icon ever needs to change in the future.
  icons: {
    icon: [
      { url: "/icon-48-v2.png", sizes: "48x48", type: "image/png" },
      { url: "/icon-96-v2.png", sizes: "96x96", type: "image/png" },
      { url: "/icon-192-v2.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512-v2.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icon-192-v2.png",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const currentUser = await getCurrentUser();
  const user = currentUser
    ? { name: currentUser.name, email: currentUser.email, isHost: !!currentUser.isHost }
    : null;
  const villaStates = getCityIndex("villa");
  const apartmentStates = getCityIndex("apartment");
  const topCityByState = getTopCityByState();
  // Hide the Hotels / Hostels nav sections until at least one such property
  // is actually live — no empty sections before the first goes public.
  const showHotels = getHotels().length > 0;
  const showHostels = getHostels().length > 0;

  return (
    <html
      lang="en"
      className={`${karla.variable} ${playfair.variable} ${cormorant.variable} ${cormorant500.variable} ${cormorant700.variable} ${manrope.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <SiteChrome
          user={user}
          villaStates={villaStates}
          apartmentStates={apartmentStates}
          topCityByState={topCityByState}
          showHotels={showHotels}
          showHostels={showHostels}
        >
          {children}
        </SiteChrome>
        <Toaster richColors position="top-center" />
        <AnalyticsScripts />
        <HideBrokenImages />
      </body>
    </html>
  );
}
