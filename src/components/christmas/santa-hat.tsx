/** Small decorative Santa hat, sitting on top of the logo mark. Purely
 * cosmetic — no pointer events, no layout footprint (absolutely positioned
 * by the caller, sized as a percentage of the logo so it scales with it). */
export function SantaHat({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 100 86"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {/* cone shadow (depth on the underside of the flop) */}
      <path
        d="M16 62 C10 34 26 10 50 6 C66 3 78 12 74 22 C71 29 62 26 57 32 C47 44 40 48 36 62 Z"
        fill="#8C2A22"
        opacity="0.45"
      />
      {/* cone */}
      <path
        d="M13 60 C7 32 24 8 48 4 C64 1 76 10 72 20 C69 27 60 24 55 30 C45 42 38 46 34 60 Z"
        fill="#C23B33"
      />
      {/* fold highlight */}
      <path
        d="M48 4 C30 8 18 26 20 48"
        stroke="#DD6158"
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
        opacity="0.55"
      />
      {/* pompom */}
      <circle cx="72" cy="17" r="10" fill="url(#santaHatPompom)" />
      {/* fur brim */}
      <rect x="6" y="56" width="36" height="14" rx="7" fill="url(#santaHatBrim)" />
      <defs>
        <radialGradient id="santaHatPompom" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E9E4D8" />
        </radialGradient>
        <linearGradient id="santaHatBrim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#EDE8DD" />
        </linearGradient>
      </defs>
    </svg>
  );
}
