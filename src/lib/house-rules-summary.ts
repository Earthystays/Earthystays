export type RulesSummaryItem = { label: string; value: string };

const TIME_RE = /(\d{1,2})(?::(\d{2}))?\s*([ap]\.?m\.?)/i;

function formatTime(match: RegExpMatchArray): string {
  const hour = match[1];
  const min = match[2] ?? "00";
  const ampm = match[3].replace(/\./g, "").toUpperCase();
  return `${hour}:${min} ${ampm}`;
}

/** Finds the first time mentioned after `keyword` within whichever house
 *  rule contains it — works whether check-in/out are one combined rule
 *  ("Check-in after 2pm, check-out before 11am") or separate ones, since it
 *  always re-slices from that rule's own keyword position. */
function findTimeFor(rules: string[], keyword: RegExp): string | undefined {
  for (const rule of rules) {
    const idx = rule.search(keyword);
    if (idx === -1) continue;
    const after = rule.slice(idx);
    const m = after.match(TIME_RE);
    if (m) return formatTime(m);
  }
  return undefined;
}

/** Only matches a deposit mention with an explicit currency marker next to
 *  the digits — if the amount isn't clearly stated, the item is omitted
 *  rather than risking a wrong or fabricated figure. */
function findDeposit(rules: string[]): string | undefined {
  for (const rule of rules) {
    if (!/deposit/i.test(rule)) continue;
    const m = rule.match(/(?:₹|rs\.?|inr)\s?([\d,]+)/i);
    if (!m) continue;
    const refundable = /refundable/i.test(rule);
    return `₹${m[1]}${refundable ? " (Refundable)" : ""}`;
  }
  return undefined;
}

/**
 * Extracts the Rules & Policies summary strip's values from the property's
 * existing data — `houseRules` free text for check-in/out time and deposit,
 * `maxGuests` from its own real field. Nothing is invented: an item that
 * can't be confidently parsed is simply omitted.
 */
export function buildRulesSummary(houseRules: string[], maxGuests: number): RulesSummaryItem[] {
  const items: RulesSummaryItem[] = [];

  const checkIn = findTimeFor(houseRules, /check[\s-]?in/i);
  if (checkIn) items.push({ label: "Check-in", value: checkIn });

  const checkOut = findTimeFor(houseRules, /check[\s-]?out/i);
  if (checkOut) items.push({ label: "Check-out", value: checkOut });

  items.push({
    label: "Max Guests",
    value: `${maxGuests} Guest${maxGuests === 1 ? "" : "s"}`,
  });

  const deposit = findDeposit(houseRules);
  if (deposit) items.push({ label: "Security Deposit", value: deposit });

  return items;
}
