"use client";

import { useState } from "react";
import { X } from "lucide-react";

const DISMISS_KEY = "christmas-banner-dismissed";

function readDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

/** Slim festive announcement bar. Dismiss is remembered for the browser
 * session only (sessionStorage) — it comes back on the next visit. */
export function ChristmasBanner({ text }: { text: string }) {
  const [dismissed, setDismissed] = useState(readDismissed);

  if (dismissed) return null;

  return (
    <div className="relative flex items-center justify-center gap-2 bg-forest-deep px-4 py-2 text-center text-[13px] text-sand sm:text-sm">
      <span aria-hidden="true">❄</span>
      <p className="truncate">{text}</p>
      <span aria-hidden="true">❄</span>
      <button
        type="button"
        aria-label="Dismiss festive announcement"
        onClick={() => {
          setDismissed(true);
          try {
            sessionStorage.setItem(DISMISS_KEY, "1");
          } catch {
            /* ignore — storage unavailable, dismissal just won't persist */
          }
        }}
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-sand/80 transition-colors hover:bg-sand/10 hover:text-sand"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
