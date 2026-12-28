/**
 * Scheduled follow-up reminder endpoint. Phase 2B workstream 1c.
 *
 * Same pattern as /api/cron/expire-holds and /api/cron/send-review-requests:
 * a plain CRON_SECRET-bearer-token route meant to be hit on a schedule by a
 * VPS crontab entry (this app runs under PM2, not Vercel — no Vercel Cron
 * here). A reasonable schedule is once a day, e.g.:
 *
 *   0 9 * * *  curl -fsS -X GET \
 *     -H "Authorization: Bearer $CRON_SECRET" \
 *     https://earthystays.com/api/cron/send-followup-reminders \
 *     >> /var/log/earthystays-followup-reminders.log 2>&1
 *
 * Safe to add to the crontab immediately: the actual sending only happens
 * when FOLLOWUP_REMINDERS_ENABLED=true is also set — until then this route
 * can be hit as often as you like and will only ever report `skipped: true`,
 * never send a real email. See followup-reminders.ts for why.
 */
import { NextResponse } from "next/server";
import { runFollowUpReminderDigest } from "@/lib/queries/followup-reminders";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 500 });
  }
  const auth = request.headers.get("authorization");
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const result = await runFollowUpReminderDigest();
  return NextResponse.json({ ok: true, ...result, at: new Date().toISOString() });
}
