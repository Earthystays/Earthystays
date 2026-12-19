"use client";

/**
 * Standalone, token-authenticated review form. Phase 1 (Guest Review
 * Automation). Deliberately a SEPARATE component from write-review.tsx's
 * dialog (that one requires a signed-in session and lives inside a modal on
 * the property page) — this one is the full-page form at /review/[token],
 * reached by guests who typically have no site session at all. Same field
 * set and visual language, posting to the token-authenticated API instead
 * of the session-authenticated /api/reviews.
 */
import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, ImagePlus, Loader2, Star, Trash2, X } from "lucide-react";
import { CATEGORY_LABELS, REVIEW_CATEGORIES, type ReviewCategory } from "@/lib/reviews-shared";

const MAX_PHOTOS = 8;
const MAX_BODY = 1000;
const RATING_WORDS = ["", "Terrible", "Fair", "Good", "Great", "Excellent"];

function StarPicker({
  value,
  onChange,
  size = "h-9 w-9",
}: {
  value: number;
  onChange: (n: number) => void;
  size?: string;
}) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          aria-label={`${n} star${n === 1 ? "" : "s"}`}
          onMouseEnter={() => setHover(n)}
          onClick={() => onChange(n)}
          className="rounded-md p-0.5 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Star
            className={`${size} transition-colors ${n <= shown ? "fill-terracotta text-terracotta" : "text-border"}`}
          />
        </button>
      ))}
    </div>
  );
}

export function TokenReviewForm({
  token,
  guestName,
  propertyPagePath,
}: {
  token: string;
  guestName: string;
  propertyPagePath: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [cats, setCats] = useState<Partial<Record<ReviewCategory, number>>>({});
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [name, setName] = useState(guestName);
  const [country, setCountry] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const ready = rating >= 1 && body.trim().length >= 20 && name.trim().length >= 2;

  async function handleFiles(files: FileList | File[]) {
    const room = MAX_PHOTOS - photos.length;
    const batch = [...files].slice(0, room);
    if (batch.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      for (const f of batch) fd.append("file", f);
      fd.append("token", token);
      const res = await fetch("/api/reviews/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error ?? "Upload failed");
      setPhotos((p) => [...p, ...data.files.map((f: { url: string }) => f.url)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed — try again.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch(`/api/review-requests/${token}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            rating,
            title,
            quote: body,
            categoryRatings: cats,
            photos,
            guestName: name,
            country,
          }),
        });
        const data = await res.json();
        if (!data.ok) {
          setError(data.error ?? "Something went wrong — try again.");
          return;
        }
        setDone(true);
      } catch {
        setError("Something went wrong — try again.");
      }
    });
  }

  if (done) {
    return (
      <div className="flex flex-col items-center rounded-2xl bg-card p-8 text-center shadow-sm ring-1 ring-border/50">
        <CheckCircle2 className="h-10 w-10 text-primary" />
        <p className="mt-4 font-display text-xl">Thank you!</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Your review has been submitted and is being reviewed by our team before it goes live.
        </p>
        <Link
          href={propertyPagePath}
          className="mt-6 inline-flex items-center justify-center rounded-full border border-border bg-background px-5 py-2.5 text-sm font-medium hover:bg-muted"
        >
          View the listing
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-7 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-border/50 sm:p-7">
      <div>
        <p className="text-sm font-medium">
          Overall rating <span className="text-terracotta">*</span>
        </p>
        <div className="mt-2 flex items-center gap-4">
          <StarPicker value={rating} onChange={setRating} />
          <span className="text-sm font-medium text-muted-foreground">{RATING_WORDS[rating]}</span>
        </div>
      </div>

      <div>
        <label htmlFor="rv-title" className="text-sm font-medium">
          Review title <span className="text-muted-foreground">(optional)</span>
        </label>
        <input
          id="rv-title"
          type="text"
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Summarize your experience in a few words"
          className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-4 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
        />
      </div>

      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="rv-body" className="text-sm font-medium">
            Your review <span className="text-terracotta">*</span>
          </label>
          <span className="text-xs tabular-nums text-muted-foreground">
            {body.length}/{MAX_BODY}
          </span>
        </div>
        <textarea
          id="rv-body"
          value={body}
          maxLength={MAX_BODY}
          onChange={(e) => setBody(e.target.value)}
          rows={5}
          placeholder="What did you like? How was the cleanliness, location, host? Any tips for future guests?"
          className="mt-2 w-full resize-y rounded-xl border border-input bg-background px-4 py-3 text-sm leading-relaxed placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
        />
        {body.trim().length > 0 && body.trim().length < 20 && (
          <p className="mt-1 text-xs text-muted-foreground">At least 20 characters.</p>
        )}
      </div>

      <div>
        <p className="text-sm font-medium">
          Category ratings <span className="text-muted-foreground">(optional)</span>
        </p>
        <div className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {REVIEW_CATEGORIES.map((key) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">{CATEGORY_LABELS[key]}</span>
              <StarPicker value={cats[key] ?? 0} onChange={(n) => setCats((c) => ({ ...c, [key]: n }))} size="h-5 w-5" />
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="text-sm font-medium">
          Photos <span className="text-muted-foreground">(optional)</span>
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          {photos.map((url, i) => (
            <div key={url} className="relative h-20 w-20 overflow-hidden rounded-lg border border-border">
              {/* eslint-disable-next-line @next/next/no-img-element -- small user-uploaded thumbnail grid, next/image overhead not worth it here */}
              <img src={url} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => setPhotos((p) => p.filter((_, idx) => idx !== i))}
                aria-label="Remove photo"
                className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border text-muted-foreground hover:bg-muted disabled:opacity-60"
            >
              {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
              <span className="text-[10px]">Add</span>
            </button>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => e.target.files && handleFiles(e.target.files)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="rv-name" className="text-sm font-medium">
            Your name <span className="text-terracotta">*</span>
          </label>
          <input
            id="rv-name"
            type="text"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring/40"
          />
        </div>
        <div>
          <label htmlFor="rv-country" className="text-sm font-medium">
            Your country <span className="text-muted-foreground">(optional)</span>
          </label>
          <input
            id="rv-country"
            type="text"
            value={country}
            maxLength={56}
            onChange={(e) => setCountry(e.target.value)}
            className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring/40"
          />
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <X className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="button"
        onClick={submit}
        disabled={!ready || pending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50 sm:w-auto"
      >
        {pending && <Loader2 className="h-4 w-4 animate-spin" />}
        Submit review
      </button>
    </div>
  );
}
