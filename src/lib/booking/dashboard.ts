/**
 * Operational date classification for the admin Bookings dashboard.
 *
 * Earthy Stays collects the advance from the guest and settles the host;
 * the host collects the remaining accommodation balance directly from the
 * guest at check-in. These helpers are purely about *when* a stay sits
 * relative to today (check-in/out windows, who's in-house) — never about
 * outstanding balances, which are not Earthy Stays receivables.
 */

const IST_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's calendar date in India time, as YYYY-MM-DD. */
export function todayIST(now: Date = new Date()): string {
  return IST_FORMATTER.format(now);
}

/** Add whole days to a YYYY-MM-DD key without timezone drift. */
export function addDaysISO(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Statuses that mean the stay isn't actually happening. */
const INACTIVE_STATUSES = new Set(["CANCELLED", "NO_SHOW"]);

export type OperationalView =
  | "checkin_today"
  | "checkin_tomorrow"
  | "checkout_today"
  | "checkout_tomorrow"
  | "staying"
  | "upcoming_7d";

export const OPERATIONAL_VIEWS: OperationalView[] = [
  "checkin_today", "checkin_tomorrow", "checkout_today", "checkout_tomorrow", "staying", "upcoming_7d",
];

export type OperationalFlags = {
  checkInToday: boolean;
  checkInTomorrow: boolean;
  checkOutToday: boolean;
  checkOutTomorrow: boolean;
  currentlyStaying: boolean;
  upcoming7Days: boolean;
};

const NONE: OperationalFlags = {
  checkInToday: false,
  checkInTomorrow: false,
  checkOutToday: false,
  checkOutTomorrow: false,
  currentlyStaying: false,
  upcoming7Days: false,
};

/** Classifies a single booking's stay window against today, for the dashboard's cards and tabs. */
export function classifyOperational(
  checkIn: string,
  checkOut: string,
  status: string,
  today: string,
): OperationalFlags {
  if (!checkIn || !checkOut || INACTIVE_STATUSES.has(status)) return NONE;

  const tomorrow = addDaysISO(today, 1);
  const weekOut = addDaysISO(today, 6);

  return {
    checkInToday: checkIn === today,
    checkInTomorrow: checkIn === tomorrow,
    checkOutToday: checkOut === today,
    checkOutTomorrow: checkOut === tomorrow,
    // Still in-house through the checkout day itself, unless already marked checked out.
    currentlyStaying: status !== "CHECKED_OUT" && checkIn <= today && today <= checkOut,
    upcoming7Days: checkIn >= today && checkIn <= weekOut,
  };
}

export function matchesOperationalView(flags: OperationalFlags, view: OperationalView): boolean {
  switch (view) {
    case "checkin_today": return flags.checkInToday;
    case "checkin_tomorrow": return flags.checkInTomorrow;
    case "checkout_today": return flags.checkOutToday;
    case "checkout_tomorrow": return flags.checkOutTomorrow;
    case "staying": return flags.currentlyStaying;
    case "upcoming_7d": return flags.upcoming7Days;
  }
}

export function isOperationalView(value: string): value is OperationalView {
  return (OPERATIONAL_VIEWS as string[]).includes(value);
}
