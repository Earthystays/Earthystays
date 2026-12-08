const LEN_CYCLE = [34, 16, 46, 22, 54, 18, 40, 26, 50, 20] as const;
const ICICLE_COUNT = 30;
const ICICLE_SPACING = 600 / ICICLE_COUNT;
const ICICLES = Array.from({ length: ICICLE_COUNT }, (_, i) => ({
  x: Math.round((i + 0.5) * ICICLE_SPACING),
  len: LEN_CYCLE[i % LEN_CYCLE.length],
}));

const BASE_Y = 38;

function icicle(x: number, len: number) {
  const w = 8;
  const tipY = BASE_Y + len;
  return `M${x - w},${BASE_Y - 2} C${x - w - 1.5},${BASE_Y + len * 0.28} ${x - 2.5},${BASE_Y + len * 0.65} ${x},${tipY} C${x + 2.5},${BASE_Y + len * 0.65} ${x + w + 1.5},${BASE_Y + len * 0.28} ${x + w},${BASE_Y - 2} Z`;
}

/** Thick snow accumulation with dense hanging icicles, laid along the top
 * edge of a container. The caller's container must be `position: relative`;
 * this renders absolutely positioned and bleeds above/below the edge. */
export function SnowIcicleBorder({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 600 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <defs>
        <linearGradient id="icicleFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#EAF4FB" />
          <stop offset="100%" stopColor="#CFE6F3" />
        </linearGradient>
        <linearGradient id="snowCapFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#F2F8FC" />
        </linearGradient>
      </defs>

      {/* soft shadow pass, offset down — cheap depth cue without a raster render */}
      <g transform="translate(0,3)" opacity="0.14">
        <path
          d="M0,16 C30,4 55,26 85,14 C115,2 145,24 178,13 C210,2 240,22 272,12
             C305,2 335,22 368,12 C400,2 430,22 462,12 C495,2 525,22 556,13
             C575,8 592,14 600,16 L600,0 L0,0 Z"
          fill="#203126"
        />
        {ICICLES.map((ic, i) => (
          <path key={i} d={icicle(ic.x, ic.len)} fill="#203126" />
        ))}
      </g>

      {/* icicles (drawn first so the snow cap seam sits over their tops) */}
      {ICICLES.map((ic, i) => (
        <path key={i} d={icicle(ic.x, ic.len)} fill="url(#icicleFill)" />
      ))}
      {/* glossy highlight streak on each icicle */}
      {ICICLES.map((ic, i) => (
        <path
          key={`hl-${i}`}
          d={`M${ic.x - 1.5},${BASE_Y + 2} C${ic.x - 1},${BASE_Y + ic.len * 0.35} ${ic.x - 0.5},${BASE_Y + ic.len * 0.6} ${ic.x},${BASE_Y + ic.len * 0.8}`}
          stroke="#FFFFFF"
          strokeWidth="1.5"
          strokeLinecap="round"
          fill="none"
          opacity="0.85"
        />
      ))}

      {/* thick snow cap — chunky, undulating, hides the icicle attachment seam */}
      <path
        d="M0,16 C30,4 55,26 85,14 C115,2 145,24 178,13 C210,2 240,22 272,12
           C305,2 335,22 368,12 C400,2 430,22 462,12 C495,2 525,22 556,13
           C575,8 592,14 600,16 L600,0 L0,0 Z"
        fill="url(#snowCapFill)"
      />
      <path
        d="M0,16 C30,4 55,26 85,14 C115,2 145,24 178,13 C210,2 240,22 272,12
           C305,2 335,22 368,12 C400,2 430,22 462,12 C495,2 525,22 556,13
           C575,8 592,14 600,16"
        fill="none"
        stroke="#DCEBF4"
        strokeWidth="1.5"
      />

      {/* sparkle highlights on the snow */}
      <circle cx="100" cy="8" r="2.2" fill="#FFFFFF" />
      <circle cx="300" cy="6" r="1.8" fill="#FFFFFF" />
      <circle cx="470" cy="8" r="2.2" fill="#FFFFFF" />
      <circle cx="200" cy="10" r="1.4" fill="#FFFFFF" opacity="0.8" />
      <circle cx="400" cy="10" r="1.4" fill="#FFFFFF" opacity="0.8" />
    </svg>
  );
}
