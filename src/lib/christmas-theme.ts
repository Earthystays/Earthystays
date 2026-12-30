/**
 * Seasonal decoration toggle. Off by default. For next Christmas, set
 * `NEXT_PUBLIC_CHRISTMAS_THEME=on` in the env file, then rebuild and restart.
 */
export const CHRISTMAS_THEME_ENABLED =
  process.env.NEXT_PUBLIC_CHRISTMAS_THEME === "on";

export const CHRISTMAS_BANNER_TEXT =
  process.env.NEXT_PUBLIC_CHRISTMAS_BANNER_TEXT ??
  "Season's greetings from Earthy Stays — festive getaways, handpicked for you.";
