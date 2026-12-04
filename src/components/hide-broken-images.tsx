"use client";

import { useEffect } from "react";

/**
 * TEMPORARY (added 2026-12-04): the property photos referenced by
 * data/villas.json and data/banners.json were lost when the old Hostinger
 * VPS lapsed and got reassigned before they could be migrated. Until
 * they're re-collected and re-uploaded, every <img> across the site that
 * 404s gets hidden instead of showing the browser's broken-image icon.
 *
 * The native "error" event on <img> doesn't bubble, so the listener has to
 * be registered on the capture phase to catch it at the document level.
 *
 * Safe to delete this file and its one usage in layout.tsx once real
 * images are back.
 */
export function HideBrokenImages() {
  useEffect(() => {
    function onError(event: Event) {
      const target = event.target;
      if (target instanceof HTMLImageElement) {
        target.style.display = "none";
      }
    }
    document.addEventListener("error", onError, true);
    return () => document.removeEventListener("error", onError, true);
  }, []);

  return null;
}
