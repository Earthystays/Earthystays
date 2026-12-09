"use client";

import { useEffect } from "react";

/** Per-session dedupe window — opening the same collection within 30
 *  minutes only counts once, so a guest who refreshes doesn't inflate
 *  the score. Mirrors villa-view-tracker.tsx. */
const DEDUPE_MS = 30 * 60 * 1000;

/**
 * Fires once per session per collection to record a view. Server-side
 * this writes to data/collection-views.json (see /api/collection-views).
 * Feeds the popularity ranking used on the homepage and /collections grid.
 */
export function CollectionViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    const storageKey = `collection-view:${slug}`;
    try {
      const last = localStorage.getItem(storageKey);
      if (last && Date.now() - Number(last) < DEDUPE_MS) return;
      localStorage.setItem(storageKey, String(Date.now()));
    } catch {
      // private mode / disabled storage — still attempt the ping
    }
    fetch("/api/collection-views", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug }),
      keepalive: true,
    }).catch(() => {
      // best-effort: a failed ping doesn't break the page
    });
  }, [slug]);
  return null;
}
