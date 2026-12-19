/**
 * Scheduled review-request endpoint. Phase 1 (Guest Review Automation).
 *
 * Same pattern as /api/cron/expire-holds: a plain CRON_SECRET-bearer-token
 * route, meant to be hit on a schedule by a VPS crontab entry (see
 * docs/review-request-automation.md) — this app runs under PM2, not
 * Vercel, so there is no Vercel Cron to wire up instead.
 *
 * Safe to hit as often as you like (every 5-15 minutes is reasonable): the
 * actual work is wrapped in a Postgres advisory lock (see
 * runReviewRequestCron in request-service.ts), so an overlapping invocation
 * — this route called again before a slow previous run finished — detects
 * the lock is held and returns immediately without doing anything, rather
 * than double-processing.
 */
import { NextResponse } from "next/server";
import { runReviewRequestCron } from "@/lib/reviews/request-service";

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

  const result = await runReviewRequestCron();
  if (result.skipped) {
    return NextResponse.json({ ok: true, skipped: true, reason: result.reason, at: new Date().toISOString() });
  }

  return NextResponse.json({
    ok: true,
    skipped: false,
    created: result.created,
    email: result.email,
    whatsapp: result.whatsapp,
    firstReminderEmail: result.firstReminderEmail,
    firstReminderWhatsapp: result.firstReminderWhatsapp,
    finalReminderEmail: result.finalReminderEmail,
    at: new Date().toISOString(),
  });
}
