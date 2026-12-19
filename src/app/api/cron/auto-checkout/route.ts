/**
 * Scheduled auto-checkout endpoint. Guest Review Automation follow-up.
 *
 * Same CRON_SECRET-bearer-token pattern as /api/cron/expire-holds and
 * /api/cron/send-review-requests — meant to be hit on a schedule by a VPS
 * crontab entry. Flips any CHECKED_IN booking to CHECKED_OUT once its
 * checkout date has fully passed, so the review-request cron has a
 * checked_out_at to work from even when nobody manually clicked the status
 * change. See src/lib/booking/auto-checkout.ts for the actual logic and
 * scope (CHECKED_IN only — never CONFIRMED).
 *
 * Safe to run on the same schedule as send-review-requests (e.g. every 15
 * minutes) — wrapped in its own Postgres advisory lock, independent of that
 * cron's lock, so an overlapping invocation of THIS job returns immediately
 * instead of double-processing.
 */
import { NextResponse } from "next/server";
import { runAutoCheckoutCron } from "@/lib/booking/auto-checkout";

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

  const result = await runAutoCheckoutCron();
  if (result.skipped) {
    return NextResponse.json({ ok: true, skipped: true, reason: result.reason, at: new Date().toISOString() });
  }

  return NextResponse.json({
    ok: true,
    skipped: false,
    checkedOut: result.checkedOut,
    failed: result.failed,
    at: new Date().toISOString(),
  });
}
