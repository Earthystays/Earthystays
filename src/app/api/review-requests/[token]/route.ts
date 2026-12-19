/**
 * Token-authenticated review flow. Phase 1 (Guest Review Automation).
 *
 * Deliberately separate from /api/reviews (the existing, signed-in,
 * opt-in self-serve review flow — untouched by this work). Most guests who
 * reach this route never created a site account, so there is no session to
 * check; the token itself — resolved by request-service.ts against the
 * review_requests table — is the only credential. Both routes ultimately
 * call the SAME submitReview() in src/lib/data/reviews.ts, so there remains
 * exactly one place a StoredReview gets created.
 */
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { REVIEW_CATEGORIES, type CategoryRatings } from "@/lib/data/reviews";
import { resolveReviewRequestByToken, submitReviewForToken } from "@/lib/reviews/request-service";

const MAX_TITLE = 120;
const MAX_BODY = 1000;
const MAX_PHOTOS = 8;

function isStar(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5;
}

/** Resolves the token for the public /review/[token] page to render. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const resolved = await resolveReviewRequestByToken(token);
  return NextResponse.json({ ok: true, ...resolved });
}

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request" }, { status: 400 });
  }

  if (!isStar(body.rating)) {
    return NextResponse.json({ ok: false, error: "Pick an overall rating." }, { status: 400 });
  }
  const quote = typeof body.quote === "string" ? body.quote.trim() : "";
  if (quote.length < 20) {
    return NextResponse.json(
      { ok: false, error: "Tell us a little more — at least 20 characters." },
      { status: 400 },
    );
  }
  if (quote.length > MAX_BODY) {
    return NextResponse.json({ ok: false, error: `Reviews are capped at ${MAX_BODY} characters.` }, { status: 400 });
  }
  const title = typeof body.title === "string" ? body.title.trim().slice(0, MAX_TITLE) : undefined;

  const categoryRatings: CategoryRatings = {};
  if (body.categoryRatings && typeof body.categoryRatings === "object") {
    for (const key of REVIEW_CATEGORIES) {
      const v = (body.categoryRatings as Record<string, unknown>)[key];
      if (isStar(v)) categoryRatings[key] = v;
    }
  }

  const photos = Array.isArray(body.photos)
    ? body.photos.filter((p): p is string => typeof p === "string" && p.startsWith("/uploads/")).slice(0, MAX_PHOTOS)
    : [];

  const guestName = typeof body.guestName === "string" && body.guestName.trim() ? body.guestName.trim().slice(0, 80) : undefined;
  const country = typeof body.country === "string" ? body.country.trim().slice(0, 56) : undefined;
  const stayMonth =
    typeof body.stayMonth === "string" && /^\d{4}-\d{2}$/.test(body.stayMonth) ? body.stayMonth : undefined;

  const result = await submitReviewForToken(token, {
    rating: body.rating,
    title,
    quote,
    categoryRatings: Object.keys(categoryRatings).length > 0 ? categoryRatings : undefined,
    photos,
    guestName,
    country,
    stayMonth,
  });

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 409 });
  }

  revalidatePath("/admin/reviews");
  return NextResponse.json({ ok: true, id: result.reviewId });
}
