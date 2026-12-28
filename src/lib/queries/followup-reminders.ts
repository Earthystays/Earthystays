/**
 * Daily overdue-follow-up email digest — Phase 2B workstream 1c.
 *
 * The in-app Follow-ups page/badge already surface overdue + due-today
 * follow-ups, but only to whoever happens to open the admin. This is the
 * actual out-of-band reminder: one email per staff member listing what's
 * on their own plate, sent by a cron route the same way
 * /api/cron/send-review-requests and /api/cron/expire-holds already are.
 *
 * Off by default, deliberately: gated on FOLLOWUP_REMINDERS_ENABLED being
 * exactly "true". Until that's set, this never sends anything — the cron
 * route can be wired up and hit on a schedule with zero risk of a real
 * email reaching anyone, same "never silently start automating" posture
 * as the rest of tonight's work. Staff with no email on file are skipped,
 * never guessed at.
 */
import { listFollowUps, listLeads, listStaff } from "./service";
import { bucketFollowUp } from "./follow-up-buckets";
import { todayIST } from "@/lib/booking/dashboard";
import { sendEmail } from "@/lib/notify";

const DATE_LONG = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export type FollowUpReminderResult =
  | { skipped: true; reason: string }
  | {
      skipped: false;
      staffEmailed: number;
      staffSkippedNoEmail: number;
      totalFollowUpsDue: number;
    };

export function followUpRemindersEnabled(): boolean {
  return process.env.FOLLOWUP_REMINDERS_ENABLED === "true";
}

export async function runFollowUpReminderDigest(): Promise<FollowUpReminderResult> {
  if (!followUpRemindersEnabled()) {
    return { skipped: true, reason: "FOLLOWUP_REMINDERS_ENABLED is not \"true\" — nothing sent" };
  }

  const [followUps, leads, staffList] = await Promise.all([listFollowUps(), listLeads(), listStaff()]);
  const today = todayIST();
  const leadById = new Map(leads.map((l) => [l.id, l]));

  const dueByStaff = new Map<string, typeof followUps>();
  for (const f of followUps) {
    const bucket = bucketFollowUp(f.dueAt, f.isCompleted, today);
    if (bucket !== "overdue" && bucket !== "today") continue;
    if (!f.assignedStaffId) continue;
    const list = dueByStaff.get(f.assignedStaffId) ?? [];
    list.push(f);
    dueByStaff.set(f.assignedStaffId, list);
  }

  let staffEmailed = 0;
  let staffSkippedNoEmail = 0;
  let totalFollowUpsDue = 0;

  for (const staffMember of staffList) {
    const due = dueByStaff.get(staffMember.id);
    if (!due || due.length === 0) continue;
    totalFollowUpsDue += due.length;

    if (!staffMember.email) {
      staffSkippedNoEmail += 1;
      continue;
    }

    const lines = due
      .slice()
      .sort((a, b) => (a.dueAt < b.dueAt ? -1 : 1))
      .map((f) => {
        const lead = leadById.get(f.leadId);
        const guestName = lead?.guestName ?? "Unknown guest";
        const when = f.dueAt < today ? `overdue since ${DATE_LONG.format(new Date(f.dueAt))}` : "due today";
        return `• ${guestName} — ${when}${f.note ? ` (${f.note})` : ""}`;
      });

    const result = await sendEmail(
      staffMember.email,
      `${due.length} follow-up${due.length === 1 ? "" : "s"} need${due.length === 1 ? "s" : ""} your attention`,
      [`Hi ${staffMember.name},`, "", "Here's what's overdue or due today:", "", ...lines, "", "Open Earthy Stays Queries to act on these."],
    );
    if (result.ok) staffEmailed += 1;
  }

  return { skipped: false, staffEmailed, staffSkippedNoEmail, totalFollowUpsDue };
}
