"use client";

import { useEffect } from "react";
import { RefreshCw, Home } from "lucide-react";

export default function AdminDashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[admin] unhandled error:", error);
  }, [error]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center py-16 text-center">
      <p className="text-xs uppercase tracking-[0.24em] text-terracotta">
        Something went wrong
      </p>
      <h1 className="admin-page-title mt-4">This page hit a snag</h1>
      <p className="mt-3 max-w-md text-sm text-muted-foreground">
        The data behind this screen failed to load. This is usually
        temporary — try again, or head back to the dashboard.
        {error.digest && (
          <span className="mt-1 block text-xs text-[#8A8072]">
            Reference: {error.digest}
          </span>
        )}
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-2 rounded-full bg-[#2A2A2A] px-6 py-3 text-sm font-medium text-white transition hover:opacity-90"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
        <a
          href="/admin"
          className="inline-flex items-center gap-2 rounded-full border border-border px-6 py-3 text-sm font-medium text-foreground transition hover:bg-muted"
        >
          <Home className="h-4 w-4" />
          Back to dashboard
        </a>
      </div>
    </div>
  );
}
