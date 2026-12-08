/** Small snowman accent, placed beside the search bar. Brand-palette scarf
 * and nose keep it from reading as generic clip art. */
export function SnowmanDecoration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 -4 90 114"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {/* soft ground shadow */}
      <ellipse cx="45" cy="103" rx="26" ry="5" fill="#203126" opacity="0.1" />

      {/* bottom sphere */}
      <circle cx="45" cy="80" r="26" fill="#FFFFFF" stroke="#E7EEF3" strokeWidth="1.5" />
      {/* middle sphere */}
      <circle cx="45" cy="46" r="19" fill="#FFFFFF" stroke="#E7EEF3" strokeWidth="1.5" />
      {/* head */}
      <circle cx="45" cy="18" r="14" fill="#FFFFFF" stroke="#E7EEF3" strokeWidth="1.5" />

      {/* arms */}
      <path d="M31 46 L10 34" stroke="#5D4330" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M10 34 L16 30 M10 34 L18 38" stroke="#5D4330" strokeWidth="2" strokeLinecap="round" />
      <path d="M59 46 L80 40" stroke="#5D4330" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M80 40 L74 35 M80 40 L75 45" stroke="#5D4330" strokeWidth="2" strokeLinecap="round" />

      {/* scarf */}
      <path d="M31 28 C38 33 52 33 59 28 L58 34 C50 38 40 38 32 34 Z" fill="#A4553A" />
      <path d="M53 32 L58 48 L50 46 L47 33 Z" fill="#A4553A" />

      {/* coal buttons */}
      <circle cx="45" cy="44" r="1.8" fill="#2A2A2A" />
      <circle cx="45" cy="56" r="1.8" fill="#2A2A2A" />
      <circle cx="45" cy="68" r="1.8" fill="#2A2A2A" />

      {/* eyes */}
      <circle cx="40" cy="15" r="1.6" fill="#2A2A2A" />
      <circle cx="50" cy="15" r="1.6" fill="#2A2A2A" />
      {/* carrot nose */}
      <path d="M45 19 L55 21.5 L45 23 Z" fill="#D4A64D" />
      {/* coal smile */}
      <circle cx="40" cy="25" r="1" fill="#2A2A2A" />
      <circle cx="44" cy="27" r="1" fill="#2A2A2A" />
      <circle cx="48" cy="25" r="1" fill="#2A2A2A" />

      {/* twig hair wisps */}
      <path d="M36 6 L33 1 M45 4 L45 -1 M54 6 L57 1" stroke="#5D4330" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
