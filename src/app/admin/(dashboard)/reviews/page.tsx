import { inArray } from "drizzle-orm";
import { getStoredReviews } from "@/lib/data/reviews";
import { getVillasWithHidden } from "@/lib/data/villas";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { ReviewsEditor } from "./editor";
import { ModerationQueue } from "./moderation-queue";
import { ReviewsStatsStrip } from "./stats-strip";

export const metadata = { title: "Reviews · Admin" };
export const dynamic = "force-dynamic";

export default async function AdminReviewsPage() {
  const stored = getStoredReviews();
  // Guest submissions carry a moderation status; team-curated records don't.
  const guestSubmitted = stored.filter((r) => r.status !== undefined);
  const curated = stored.filter((r) => r.status === undefined);
  const allVillas = getVillasWithHidden();
  const villaNames = Object.fromEntries(allVillas.map((v) => [v.slug, v.name]));
  const villas = allVillas
    .map((v) => ({
      slug: v.slug,
      name: v.name,
      location: [v.city, v.state].filter(Boolean).join(", "),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Guest Review Automation (Phase 1) — resolve the human-readable booking
  // number for every review the automation linked to a booking, so the
  // moderation queue can show "Booking ES-20260115-000042" instead of a raw
  // Postgres uuid. Reviews themselves stay file-based; this is read-only.
  const bookingIds = [...new Set(guestSubmitted.map((r) => r.bookingId).filter((id): id is string => Boolean(id)))];
  const bookingRows =
    bookingIds.length > 0
      ? await getDb().query.bookings.findMany({
          where: inArray(schema.bookings.id, bookingIds),
          columns: { id: true, bookingNumber: true },
        })
      : [];
  const bookingNumbers = Object.fromEntries(bookingRows.map((b) => [b.id, b.bookingNumber]));

  return (
    <div>
      <header>
        <h1 className="admin-page-title">Guest Reviews</h1>
        <p className="admin-subtitle mt-3 max-w-2xl">
          Guest submissions land in the moderation queue below — nothing shows
          on the site until you approve it. The editor underneath manages
          team-curated reviews and the home-page Featured picks.
        </p>
      </header>

      <div className="mt-6">
        <ReviewsStatsStrip reviews={stored} />
      </div>

      <ModerationQueue reviews={guestSubmitted} villaNames={villaNames} bookingNumbers={bookingNumbers} />

      <div className="mt-12 border-t border-border/60 pt-8">
        <h2 className="admin-section-title">Curated reviews</h2>
        <ReviewsEditor initial={curated} villas={villas} />
      </div>
    </div>
  );
}
