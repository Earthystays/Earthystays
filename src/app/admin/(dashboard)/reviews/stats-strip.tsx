import type { ReactNode } from "react";
import { Star, Clock, CheckCircle2, XCircle, List } from "lucide-react";
import { getAverageRating, type StoredReview } from "@/lib/reviews-shared";
import { isPublicReview } from "@/lib/data/reviews";

function Tile({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card px-4 py-3.5">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="admin-numeric text-lg font-semibold leading-tight">{value}</p>
        <p className="text-[11px] text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

/** Requirement #5 — Total / Average / Pending / Published / Rejected, at a
 *  glance above the moderation queue. Computed over ALL stored reviews
 *  (curated + guest-submitted); average is over published ones only, since
 *  that's what guests actually see. */
export function ReviewsStatsStrip({ reviews }: { reviews: StoredReview[] }) {
  const total = reviews.length;
  const published = reviews.filter(isPublicReview);
  const pending = reviews.filter((r) => r.status === "pending").length;
  const rejected = reviews.filter((r) => r.status === "rejected").length;
  const average = getAverageRating(published);

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      <Tile icon={<List className="h-4 w-4" />} label="Total reviews" value={String(total)} />
      <Tile
        icon={<Star className="h-4 w-4" />}
        label="Average rating"
        value={published.length > 0 ? average.toFixed(1) : "—"}
      />
      <Tile icon={<Clock className="h-4 w-4" />} label="Pending" value={String(pending)} />
      <Tile icon={<CheckCircle2 className="h-4 w-4" />} label="Published" value={String(published.length)} />
      <Tile icon={<XCircle className="h-4 w-4" />} label="Rejected" value={String(rejected)} />
    </div>
  );
}
