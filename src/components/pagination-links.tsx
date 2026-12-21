import Link from "next/link";

/**
 * Plain server-rendered Prev/Next — no client JS, works with search engines
 * and with JS disabled. Preserves every other search param (filters, sort)
 * except `page` itself.
 */
export function PaginationLinks({
  basePath,
  searchParams,
  page,
  totalPages,
}: {
  basePath: string;
  searchParams: Record<string, string | string[] | undefined>;
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;

  function hrefFor(p: number): string {
    const qs = new URLSearchParams();
    for (const [key, value] of Object.entries(searchParams)) {
      if (key === "page" || value === undefined) continue;
      if (Array.isArray(value)) value.forEach((v) => qs.append(key, v));
      else qs.set(key, value);
    }
    if (p > 1) qs.set("page", String(p));
    const query = qs.toString();
    return `${basePath}${query ? `?${query}` : ""}`;
  }

  return (
    <nav
      aria-label="Pagination"
      className="mt-10 flex items-center justify-center gap-4"
    >
      {page > 1 ? (
        <Link
          href={hrefFor(page - 1)}
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-sand/50"
        >
          ← Previous
        </Link>
      ) : (
        <span className="rounded-full border border-border/40 px-4 py-2 text-sm text-muted-foreground/50">
          ← Previous
        </span>
      )}
      <span className="text-sm text-muted-foreground">
        Page {page} of {totalPages}
      </span>
      {page < totalPages ? (
        <Link
          href={hrefFor(page + 1)}
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-sand/50"
        >
          Next →
        </Link>
      ) : (
        <span className="rounded-full border border-border/40 px-4 py-2 text-sm text-muted-foreground/50">
          Next →
        </span>
      )}
    </nav>
  );
}

export const LISTING_PAGE_SIZE = 10000;
