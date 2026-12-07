/**
 * llms.txt — an informal, emerging convention (no official spec yet) for
 * giving LLM crawlers a short, stable summary of the site plus its key
 * URLs, similar in spirit to robots.txt/sitemap.xml but aimed at language
 * models rather than search indexers.
 */
const BODY = `# Earthy Stays

> Handpicked villas, apartments, hotels and hostels across India, plus host-led local experiences. Direct booking, no OTA markup.

Earthy Stays curates and manages short-term rental properties across Goa, Maharashtra, Rajasthan, Karnataka and Himachal Pradesh, and runs a marketplace of host-led experiences (food walks, cruises, cooking classes, and more) alongside them.

## Key pages

- Villas: https://earthystays.com/villas
- Apartments: https://earthystays.com/apartments
- Hotels: https://earthystays.com/hotels
- Hostels: https://earthystays.com/hostels
- Destinations: https://earthystays.com/locations
- Collections: https://earthystays.com/collections
- Experiences: https://earthystays.com/experiences
- About: https://earthystays.com/about
- Journal (travel guides): https://earthystays.com/journal

## Other machine-readable resources

- Sitemap: https://earthystays.com/sitemap.xml
- Robots: https://earthystays.com/robots.txt
`;

export async function GET() {
  return new Response(BODY, {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
