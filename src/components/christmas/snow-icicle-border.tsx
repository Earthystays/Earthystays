// One continuous puffy-cloud-topped, drippy-bottomed snow shape — a
// single outlined path, not layered gradients/shadows — modeled directly
// on the StayVista reference: smooth rounded humps on top melting
// straight into pointed drips of varying depth along the bottom, with a
// crisp pale-blue outline giving it a flat "sticker" edge.

const VIEW_W = 600;
const VIEW_H = 90;
const MARGIN = 10;

// Top: smooth rounded humps (elliptical arcs), like a row of snowballs.
const SHOULDER_Y = 34;
const HUMP_PEAK_Y = 10;
const HUMP_WIDTH = 58;
const HUMP_RX = HUMP_WIDTH / 2;
const HUMP_RY = SHOULDER_Y - HUMP_PEAK_Y;
const HUMP_COUNT = Math.ceil((VIEW_W + MARGIN * 2) / HUMP_WIDTH);

function topHumpsPath(): string {
  let d = `M${-MARGIN},${SHOULDER_Y}`;
  for (let i = 0; i < HUMP_COUNT; i++) {
    const endX = -MARGIN + (i + 1) * HUMP_WIDTH;
    d += ` A${HUMP_RX},${HUMP_RY} 0 0 1 ${endX},${SHOULDER_Y}`;
  }
  return d;
}

// Bottom: pointed drips of varying depth, with flat shoulder-height gaps
// between them — some paired close together, some long and isolated,
// echoing the reference's irregular melt rhythm.
const DRIPS = [
  { x: 36, len: 14, hw: 9 },
  { x: 68, len: 30, hw: 10 },
  { x: 190, len: 20, hw: 10 },
  { x: 290, len: 48, hw: 14 },
  { x: 398, len: 16, hw: 9 },
  { x: 428, len: 32, hw: 10 },
  { x: 458, len: 18, hw: 9 },
  { x: 560, len: 36, hw: 12 },
] as const;

function bottomDripsPath(): string {
  // Traced right-to-left (continuing on from the end of the top path).
  // Each drip stays full-width (parallel sides) for most of its depth and
  // only tapers to a point in the final third — a real icicle/drip is
  // fat at the base, not a thin triangle for its whole length.
  const sorted = [...DRIPS].sort((a, b) => b.x - a.x);
  let d = "";
  let cursorX = VIEW_W + MARGIN;
  for (const drip of sorted) {
    const rightShoulderX = drip.x + drip.hw;
    const leftShoulderX = drip.x - drip.hw;
    const taperStartY = SHOULDER_Y + drip.len * 0.62;
    const tipY = SHOULDER_Y + drip.len;
    if (cursorX > rightShoulderX) {
      d += ` L${rightShoulderX},${SHOULDER_Y}`;
    }
    d += ` L${rightShoulderX},${taperStartY}`;
    d += ` Q${rightShoulderX},${tipY - 4} ${drip.x},${tipY}`;
    d += ` Q${leftShoulderX},${tipY - 4} ${leftShoulderX},${taperStartY}`;
    d += ` L${leftShoulderX},${SHOULDER_Y}`;
    cursorX = leftShoulderX;
  }
  d += ` L${-MARGIN},${SHOULDER_Y}`;
  return d;
}

const SNOW_PATH = `${topHumpsPath()}${bottomDripsPath()} Z`;

/** Snow accumulation with dripping points along the bottom edge, laid
 * along the top of a container. One continuous outlined shape — a flat,
 * crisp "sticker" style rather than layered gradients. The caller's
 * container must be `position: relative`; this renders absolutely
 * positioned and bleeds above/below the edge. */
export function SnowIcicleBorder({ className }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d={SNOW_PATH} fill="#FFFFFF" stroke="#B9D3EC" strokeWidth="2.5" strokeLinejoin="round" />

      {/* sparkle highlights on the snow */}
      <circle cx="90" cy="20" r="2.2" fill="#FFFFFF" stroke="#B9D3EC" strokeWidth="1" />
      <circle cx="340" cy="18" r="1.8" fill="#FFFFFF" stroke="#B9D3EC" strokeWidth="1" />
      <circle cx="510" cy="20" r="2.2" fill="#FFFFFF" stroke="#B9D3EC" strokeWidth="1" />
    </svg>
  );
}
