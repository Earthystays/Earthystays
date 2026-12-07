import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    // "/" was allowed with no disallow rule at all — /admin and /api were
    // openly crawlable. _next/static isn't listed because it's served from
    // under "/", which stays allowed; nothing here blocks it.
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api"] },
    sitemap: "https://earthystays.com/sitemap.xml",
  };
}
