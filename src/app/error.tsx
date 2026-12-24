"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[site] unhandled error:", error);
  }, [error]);

  return (
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-24 text-center">
      <p className="text-xs uppercase tracking-[0.24em] text-terracotta">
        Something went wrong
      </p>
      <h1 className="mt-4 font-display text-5xl sm:text-6xl">
        That didn&apos;t load right
      </h1>
      <p className="mt-4 max-w-md text-muted-foreground">
        We hit an unexpected error getting this page ready. Please try
        again, or head back to somewhere beautiful.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:opacity-90"
        >
          Try again
        </button>
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-full border border-border px-6 py-3 text-sm font-medium text-foreground transition hover:bg-muted"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}
