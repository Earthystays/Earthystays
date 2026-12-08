/**
 * Seasonal decoration toggle. Flip `NEXT_PUBLIC_CHRISTMAS_THEME=off` in
 * .env.local (and on the VPS) to turn every festive decoration off without
 * touching code — nothing else in the site depends on this flag.
 */
export const CHRISTMAS_THEME_ENABLED =
  process.env.NEXT_PUBLIC_CHRISTMAS_THEME !== "off";

export const CHRISTMAS_BANNER_TEXT =
  process.env.NEXT_PUBLIC_CHRISTMAS_BANNER_TEXT ??
  "Season's greetings from Earthy Stays — festive getaways, handpicked for you.";
