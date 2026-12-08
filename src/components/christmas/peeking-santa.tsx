/** Santa illustration peeking in from the bottom-left of the viewport.
 * `fixed` + `pointer-events-none`, so it never intercepts clicks/scroll and
 * sits behind the WhatsApp float (which stacks above it). Most of the body
 * is pushed off-canvas — only the head/shoulders/gift-sack "peek" over the
 * edge. Shaded with layered gradients to read as more than flat clip art. */
export function PeekingSanta({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 230"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <defs>
        <linearGradient id="santaCoat" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stopColor="#D8463C" />
          <stop offset="55%" stopColor="#C23B33" />
          <stop offset="100%" stopColor="#A62E27" />
        </linearGradient>
        <linearGradient id="santaCoatLight" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E7645A" />
          <stop offset="100%" stopColor="#C23B33" />
        </linearGradient>
        <linearGradient id="santaSack" x1="0.15" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stopColor="#4F6B4A" />
          <stop offset="100%" stopColor="#334A30" />
        </linearGradient>
        <radialGradient id="santaCheek" cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#F0A98C" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#F0A98C" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="santaFace" cx="42%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#F6D2AE" />
          <stop offset="100%" stopColor="#E9BC93" />
        </radialGradient>
        <linearGradient id="santaFur" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#ECE7DB" />
        </linearGradient>
      </defs>

      {/* ground/body shadow for lift off the background */}
      <ellipse cx="95" cy="222" rx="90" ry="14" fill="#111" opacity="0.1" />

      {/* gift sack, slung up behind the shoulder — enlarged, dominant shape */}
      <g transform="rotate(-8 160 68)">
        <path
          d="M100 100 C80 72 86 32 118 14 C150 2 192 6 212 36 C232 66 224 102 190 120 C158 136 118 130 100 100 Z"
          fill="url(#santaSack)"
        />
        {/* sack texture flecks */}
        <circle cx="128" cy="48" r="3.4" fill="#5E7A57" />
        <circle cx="156" cy="34" r="2.8" fill="#5E7A57" />
        <circle cx="178" cy="64" r="3.4" fill="#2B3F28" />
        <circle cx="140" cy="88" r="2.8" fill="#2B3F28" />
        <circle cx="168" cy="98" r="2.4" fill="#5E7A57" />
        <circle cx="196" cy="58" r="2.6" fill="#2B3F28" />
        <circle cx="186" cy="92" r="2.2" fill="#5E7A57" />
        {/* cinched neck + ribbon */}
        <path d="M96 46 C100 28 116 16 134 16 C150 16 160 28 160 42 L146 48 C140 36 122 36 112 48 Z" fill="#8c6a3a" />
        <path d="M112 20 L120 46 M134 18 L136 46 M150 24 L146 46" stroke="#D4A64D" strokeWidth="3.4" strokeLinecap="round" />
      </g>

      {/* waving arm — rotates about the shoulder joint. Pivot is a
          percentage (69.8%, 85.7%) of the arm's OWN bounding box
          (fill-box, the CSS spec default reference box — the most
          reliably supported option across browsers, unlike view-box)
          corresponding to the shoulder point, so no exotic transform-box
          value or nested-translate workaround is needed. */}
      <g className="peeking-santa-arm">
        <path
          d="M78 170 C64 158 58 134 68 114 C74 102 88 100 92 110 C96 120 88 126 82 134 C74 146 80 162 94 170 Z"
          fill="url(#santaCoat)"
        />
        <path d="M68 114 C72 106 82 102 90 108" stroke="#E7645A" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.5" />
        <circle cx="66" cy="113" r="13" fill="url(#santaFur)" />
      </g>

      {/* body / coat */}
      <path
        d="M8 230 C2 182 18 134 62 114 C108 92 164 108 180 156 C188 180 182 206 182 230 Z"
        fill="url(#santaCoat)"
      />
      <path
        d="M30 150 C55 134 95 128 130 140 C150 147 162 158 168 172"
        stroke="url(#santaCoatLight)"
        strokeWidth="10"
        strokeLinecap="round"
        fill="none"
        opacity="0.35"
      />
      {/* belt */}
      <path d="M14 196 C62 210 128 210 180 196 L180 212 C128 226 62 226 14 212 Z" fill="#33251E" />
      <rect x="82" y="196" width="20" height="20" rx="3" fill="#D4A64D" stroke="#A9833A" strokeWidth="1.5" />
      {/* fur hem */}
      <path d="M8 230 C56 242 134 242 182 230 L182 214 C134 224 56 224 8 214 Z" fill="url(#santaFur)" />

      {/* head */}
      <circle cx="72" cy="80" r="36" fill="url(#santaFace)" />
      <ellipse cx="50" cy="88" rx="9" ry="7" fill="url(#santaCheek)" />
      <ellipse cx="96" cy="88" rx="9" ry="7" fill="url(#santaCheek)" />

      {/* beard */}
      <path
        d="M38 86 C35 118 56 142 74 142 C94 142 114 118 110 86
           C106 108 92 118 74 118 C56 118 42 108 38 86 Z"
        fill="url(#santaFur)"
      />
      <path
        d="M46 80 C48 100 58 110 74 110 C90 110 100 98 102 80
           C98 96 88 104 74 104 C60 104 50 96 46 80 Z"
        fill="#FFFFFF"
      />
      {/* moustache */}
      <path
        d="M52 80 C60 88 68 88 74 83 C80 88 88 88 96 80 C88 77 80 82 74 82 C68 82 60 77 52 80 Z"
        fill="#FDFBF7"
      />

      {/* smile — a clear, deliberate curve under the moustache so the
          expression reads at a glance, not just implied by the cheeks */}
      <path
        d="M57 92 C63 100 85 100 91 92"
        stroke="#8B4A3A"
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M61 94 C66 99 82 99 87 94"
        fill="#D96B55"
        opacity="0.9"
      />

      {/* nose + eyes + brows */}
      <circle cx="74" cy="80" r="5.5" fill="#E0936F" />
      <path d="M55 68 C58 64 64 64 67 68" stroke="#3A2A22" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <path d="M81 68 C84 64 90 64 93 68" stroke="#3A2A22" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <circle cx="61" cy="73" r="2.1" fill="#2A2A2A" />
      <circle cx="87" cy="73" r="2.1" fill="#2A2A2A" />
      <circle cx="62" cy="72" r="0.7" fill="#fff" />
      <circle cx="88" cy="72" r="0.7" fill="#fff" />

      {/* hat, matching the brand hat style */}
      <path
        d="M36 62 C28 32 48 6 82 6 C112 6 126 26 116 40 C110 48 96 44 88 52 C72 70 58 66 48 78 Z"
        fill="#8C2A22"
        opacity="0.45"
      />
      <path
        d="M34 60 C26 30 46 4 80 4 C110 4 124 24 114 38 C108 46 94 42 86 50 C70 68 56 64 46 76 Z"
        fill="url(#santaCoat)"
      />
      <path
        d="M80 4 C54 10 38 32 40 58"
        stroke="#E7645A"
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
        opacity="0.55"
      />
      <circle cx="116" cy="33" r="12" fill="url(#santaFur)" />
      <rect x="28" y="56" width="42" height="17" rx="8.5" fill="url(#santaFur)" />
    </svg>
  );
}
