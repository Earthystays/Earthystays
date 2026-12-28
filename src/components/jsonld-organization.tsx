/**
 * Organization JSON-LD for the homepage.
 *
 * Tells Google: this is Earthy Stays, a brand, here's the logo + contact.
 * Over time this is what powers:
 *   - Logo next to the brand name in search results
 *   - Knowledge-panel candidacy on right-hand side of Google
 *   - Cleaner "About this result" cards
 *
 * Sitelinks (the StayVista-style quick-link tree) are awarded by Google
 * based on site authority + traffic — structured data helps but doesn't
 * guarantee them. They typically appear once a brand has been crawled +
 * trusted for several months.
 */
export function OrganizationJsonLd() {
  const data = {
    "@context": "https://schema.org",
    // Stable @id so the WebSite node below can point "publisher" at this
    // exact entity — ties the two nodes into one brand graph instead of
    // two disconnected ones, which helps Google disambiguate "Earthy Stays"
    // from unrelated namesakes (e.g. the Kolkata homestay at earthystays.in).
    "@id": "https://earthystays.com/#organization",
    // Both types on one node: LodgingBusiness for local-business rich
    // results, Organization so Google can treat it as the site's brand
    // entity (logo, knowledge panel candidacy).
    "@type": ["Organization", "LodgingBusiness"],
    name: "Earthy Stays",
    legalName: "Earthy Stays",
    url: "https://earthystays.com",
    logo: "https://earthystays.com/icon-512-v2.png",
    image: "https://earthystays.com/opengraph-image.jpg",
    description:
      "Curated villa rentals across India — Goa beachfront homes, hill retreats, heritage stays. Private pools, full staff, unforgettable stays.",
    telephone: "+91-9657100004",
    email: "reservations@earthyrooms.com",
    address: {
      "@type": "PostalAddress",
      addressCountry: "IN",
      addressRegion: "Goa",
    },
    areaServed: {
      "@type": "Country",
      name: "India",
    },
    // Verified Earthy Stays profiles. The handle is `earthystays_official` —
    // the previously commented-out `earthystays` is not our account.
    sameAs: ["https://www.instagram.com/earthystays_official/"].filter(Boolean),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

/** WebSite JSON-LD for the homepage — the site as a distinct entity from
 *  the Organization/LodgingBusiness node above. */
export function WebSiteJsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Earthy Stays",
    url: "https://earthystays.com",
    // Points at the Organization node's @id above rather than repeating it
    // inline, so Google reads WebSite + Organization as one entity.
    publisher: { "@id": "https://earthystays.com/#organization" },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
