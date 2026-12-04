/**
 * Scheduled hold-cleanup endpoint. Phase 1.
 *
 * Inventory holds and their bookings expire lazily everywhere else in the
 * codebase (availability checks call `isDateRangeAvailable`, which treats a
 * past-`expiresAt` hold as already gone) — nothing depends on this route for
 * correctness. Its only job is to flip the DB rows (`active` → `expired`,
 * `PENDING_PAYMENT` → `EXPIRED`) proactively so stale holds don't linger
 * forever in admin lists and reports, using the exact same `expireHolds()`
 * the lazy-expiry path uses (re-exported as `expireStaleHolds` from
 * `admin-service.ts`) — there is only one expiry implementation.
 *
 * DEPLOYMENT — verified against the real project, not assumed:
 * there is no `vercel.json` anywhere in this repo, and `ecosystem.config.cjs`
 * + `scripts/deploy.sh` show this app runs under PM2 on a VPS
 * (`pm2 reload earthystays`), not Vercel — so Vercel Cron does not apply
 * here. The existing precedent for a scheduled job in this codebase is
 * `scripts/backup.sh`, wired up with a plain system crontab entry (see its
 * header comment). This route follows the same pattern: it's a normal
 * authenticated HTTP endpoint, and something needs to hit it on a schedule.
 * Two ways to do that, in order of how closely they match the existing
 * `backup.sh` precedent:
 *
 *   1. (Matches the existing pattern) Add a crontab entry on the VPS that
 *      curls this route with the CRON_SECRET bearer token, e.g. every 15
 *      minutes:
 *
 *        crontab -e
 *        every-15-minutes  curl -fsS -X GET \
 *          -H "Authorization: Bearer $CRON_SECRET" \
 *          https://earthystays.com/api/cron/expire-holds \
 *          >> /var/log/earthystays-expire-holds.log 2>&1
 *
 *      (spelled out as "every-15-minutes" only so this comment isn't
 *      mistaken for a literal crontab line — replace with standard 5-field
 *      cron syntax, e.g. `*\/15 * * * *`.) CRON_SECRET needs to be available
 *      to that crontab's shell (e.g. sourced from `.env.production`, or
 *      hard-coded into the crontab line since only root/the deploy user can
 *      read it) — it is NOT currently defined anywhere in this repo; see
 *      the readiness report for the exact `.env` addition needed.
 *
 *   2. A PM2-managed Node cron process (e.g. `node-cron` inside a second
 *      `ecosystem.config.cjs` app) calling `expireStaleHolds()` directly, no
 *      HTTP hop at all — closer to "one process, in-process schedule" than
 *      "one process, exposed over HTTP", but a bigger change to
 *      ecosystem.config.cjs than this task scope covers.
 *
 * Route auth: an Authorization: Bearer <CRON_SECRET> header is required.
 * Without CRON_SECRET configured, the route refuses ALL requests (500)
 * rather than silently running unauthenticated — it will not run at all
 * until that env var is set, by design.
 */
import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { expireStaleHolds } from "@/lib/booking/admin-service";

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

  const result = await expireStaleHolds({ db: getDb() });

  return NextResponse.json({
    ok: true,
    expiredHolds: result.expiredHolds,
    expiredBookings: result.expiredBookings,
    at: new Date().toISOString(),
  });
}
