import type { CSSProperties } from "react";

const FLAKES = [
  { left: 3, size: 5, duration: 11, delay: -2, drift: 18, opacity: 0.8 },
  { left: 9, size: 3, duration: 8, delay: -6, drift: -12, opacity: 0.55 },
  { left: 16, size: 6, duration: 13, delay: -9, drift: 22, opacity: 0.7 },
  { left: 23, size: 4, duration: 9.5, delay: -1, drift: -16, opacity: 0.6 },
  { left: 30, size: 3, duration: 7.5, delay: -4, drift: 14, opacity: 0.5 },
  { left: 37, size: 5, duration: 12, delay: -7, drift: -20, opacity: 0.75 },
  { left: 44, size: 4, duration: 10, delay: -3, drift: 10, opacity: 0.6 },
  { left: 51, size: 6, duration: 14, delay: -11, drift: -18, opacity: 0.8 },
  { left: 58, size: 3, duration: 8.5, delay: -5, drift: 16, opacity: 0.5 },
  { left: 65, size: 5, duration: 11.5, delay: -8, drift: -14, opacity: 0.7 },
  { left: 72, size: 4, duration: 9, delay: -2.5, drift: 20, opacity: 0.6 },
  { left: 79, size: 6, duration: 13.5, delay: -10, drift: -22, opacity: 0.8 },
  { left: 86, size: 3, duration: 7, delay: -6.5, drift: 12, opacity: 0.55 },
  { left: 93, size: 5, duration: 12.5, delay: -4.5, drift: -16, opacity: 0.7 },
  { left: 98, size: 4, duration: 10.5, delay: -9.5, drift: 18, opacity: 0.6 },
  { left: 12, size: 4, duration: 10, delay: -12, drift: 10, opacity: 0.55 },
  { left: 48, size: 3, duration: 8, delay: -13, drift: -10, opacity: 0.5 },
  { left: 68, size: 5, duration: 12, delay: -14, drift: 16, opacity: 0.7 },
] as const;

/** Lightweight CSS-only falling snow. Fixed + pointer-events-none, so it
 * never blocks clicks/scroll/search. A fixed, hand-picked flake list keeps
 * this server-renderable (no randomness, so no hydration mismatch) and the
 * count stays low (18) for performance. Respects prefers-reduced-motion. */
export function FallingSnow({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 overflow-hidden ${className ?? ""}`}
    >
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="christmas-snowflake absolute top-0 rounded-full bg-white"
          style={
            {
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              "--snow-drift": `${f.drift}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
