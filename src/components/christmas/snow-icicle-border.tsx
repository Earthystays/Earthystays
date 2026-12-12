// Chunky, rounded "dripping icing" snow — a bumpy cloud-like top
// silhouette, a thick snow mass, and a handful of fat teardrop icicles
// with blunt rounded tips (not thin pointed spikes). Modeled on
// StayVista's seasonal treatment: fewer, bigger, softer shapes read as
// snow; lots of thin triangles read as spikes.

const VIEW_W = 600;
const VIEW_H = 120;

// Top silhouette: a row of rounded bumps, like a cloud bank.
const BUMP_TROUGH_Y = 24;
const BUMP_PEAK_Y = 2;
const BUMP_WIDTH = 54;
const BUMP_COUNT = Math.ceil((VIEW_W + 20) / BUMP_WIDTH);

function topBumpsPath() {
  let d = `M-10,${BUMP_TROUGH_Y}`;
  for (let i = 0; i < BUMP_COUNT; i++) {
    const startX = -10 + i * BUMP_WIDTH;
    const midX = startX + BUMP_WIDTH / 2;
    const endX = startX + BUMP_WIDTH;
    d += ` Q${midX},${BUMP_PEAK_Y} ${endX},${BUMP_TROUGH_Y}`;
  }
  return d;
}

// Bottom edge of the snow mass — one gentle, low-amplitude wave (not
// spiky), traced left-to-right.
const MASS_BASE_Y = 44;
const BOTTOM_WAVE = `C180,${MASS_BASE_Y + 10} 300,${MASS_BASE_Y - 8} 420,${MASS_BASE_Y + 6} S560,${MASS_BASE_Y - 6} ${VIEW_W + 10},${MASS_BASE_Y}`;

const SNOW_MASS_PATH = `${topBumpsPath()} L${VIEW_W + 10},${BUMP_TROUGH_Y} L${VIEW_W + 10},${MASS_BASE_Y} ${BOTTOM_WAVE} L-10,${MASS_BASE_Y} Z`;

const DRIPS = [
  { x: 70, len: 48 },
  { x: 190, len: 70 },
  { x: 300, len: 38 },
  { x: 410, len: 64 },
  { x: 520, len: 44 },
] as const;

function dripPath(x: number, len: number) {
  const w = 16; // half-width — stays this wide for most of the drip's length
  const r = 8; // radius of the rounded tip
  const topY = MASS_BASE_Y - 4;
  const tipY = MASS_BASE_Y + len;
  const neckY = tipY - r;
  // Full width from the snow mass down to 72% of the length, THEN taper
  // into the rounded tip — a real icicle/drip stays thick and only
  // narrows right at the very end, not gradually over its whole length.
  const shoulderY = MASS_BASE_Y + len * 0.72;
  return `M${x - w},${topY}
    L${x - w},${shoulderY}
    Q${x - w},${neckY} ${x - r},${neckY}
    A${r},${r} 0 0 0 ${x + r},${neckY}
    Q${x + w},${neckY} ${x + w},${shoulderY}
    L${x + w},${topY}
    Z`;
}

/** Chunky snow accumulation with a handful of fat, rounded-tip icicles,
 * laid along the top edge of a container. The caller's container must be
 * `position: relative`; this renders absolutely positioned and bleeds
 * above/below the edge. */
export function SnowIcicleBorder({ className }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <defs>
        <linearGradient id="snowDripFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="60%" stopColor="#F2F8FC" />
          <stop offset="100%" stopColor="#DCEEF7" />
        </linearGradient>
        <linearGradient id="snowMassFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#F4F9FC" />
        </linearGradient>
      </defs>

      {/* soft shadow pass, offset down — cheap depth cue without a raster render */}
      <g transform="translate(0,4)" opacity="0.12">
        <path d={SNOW_MASS_PATH} fill="#203126" />
        {DRIPS.map((d, i) => (
          <path key={i} d={dripPath(d.x, d.len)} fill="#203126" />
        ))}
      </g>

      {/* drips (drawn first so the snow mass seam sits over their tops) */}
      {DRIPS.map((d, i) => (
        <path key={i} d={dripPath(d.x, d.len)} fill="url(#snowDripFill)" />
      ))}
      {/* soft blue shading down one side of each drip, for a rounded/icy feel */}
      {DRIPS.map((d, i) => (
        <path
          key={`shade-${i}`}
          d={`M${d.x + 3},${MASS_BASE_Y} C${d.x + 6},${MASS_BASE_Y + d.len * 0.4} ${d.x + 6},${MASS_BASE_Y + d.len * 0.75} ${d.x + 3},${MASS_BASE_Y + d.len - 4}`}
          stroke="#CFE6F3"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          opacity="0.7"
        />
      ))}
      {/* glossy highlight on the opposite side */}
      {DRIPS.map((d, i) => (
        <path
          key={`hl-${i}`}
          d={`M${d.x - 4},${MASS_BASE_Y + 3} C${d.x - 5},${MASS_BASE_Y + d.len * 0.35} ${d.x - 4},${MASS_BASE_Y + d.len * 0.6} ${d.x - 3},${MASS_BASE_Y + d.len * 0.78}`}
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
          opacity="0.9"
        />
      ))}

      {/* thick snow mass — bumpy cloud-like top, gentle wavy bottom */}
      <path d={SNOW_MASS_PATH} fill="url(#snowMassFill)" />
      <path d={topBumpsPath()} fill="none" stroke="#E7F0F6" strokeWidth="1.5" />

      {/* sparkle highlights on the snow */}
      <circle cx="90" cy="10" r="2.2" fill="#FFFFFF" />
      <circle cx="260" cy="8" r="1.8" fill="#FFFFFF" />
      <circle cx="440" cy="10" r="2.2" fill="#FFFFFF" />
      <circle cx="170" cy="14" r="1.4" fill="#FFFFFF" opacity="0.8" />
      <circle cx="370" cy="14" r="1.4" fill="#FFFFFF" opacity="0.8" />
    </svg>
  );
}
