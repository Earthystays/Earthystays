"use client";

import { useEffect } from "react";

/** Per-session dedupe window — opening the same destination within 30
 *  minutes only counts once, so a guest who refreshes doesn't inflate
 *  the score. Mirrors villa-view-tracker.tsx. */
const DEDUPE_MS = 30 * 60 * 1000;

/**
 * Fires once per session per destination (state+city) to record a view.
 * Server-side this writes to data/destination-views.json (see
 * /api/destination-views). Feeds the popularity ranking used on the
 * homepage and /locations destination grids.
 */
export function DestinationViewTracker({
  stateSlug,
  citySlug,
}: {
  stateSlug: string;
  citySlug: string;
}) {
  useEffect(() => {
    const key = `${stateSlug}/${citySlug}`;
    const storageKey = `destination-view:${key}`;
    try {
      const last = localStorage.getItem(storageKey);
      if (last && Date.now() - Number(last) < DEDUPE_MS) return;
      localStorage.setItem(storageKey, String(Date.now()));
    } catch {
      // private mode / disabled storage — still attempt the ping
    }
    fetch("/api/destination-views", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key }),
      keepalive: true,
    }).catch(() => {
      // best-effort: a failed ping doesn't break the page
    });
  }, [stateSlug, citySlug]);
  return null;
}
