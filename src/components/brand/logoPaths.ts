/*
 * LUMIO wordmark geometry, shared by the SVG logo and the 3D mic engraving.
 *
 * Heavy, forward-leaning block letters with a spiky ink burst exploding
 * out of the O, whose counter is punched through both. Drawn on a 24-unit
 * cap height, then sheared so the whole word leans into the burst.
 */

// Burst: irregular spikes whose concave sides curve in toward the O.
export const BURST_CENTER = { x: 85, y: 12 };
const SPIKES: Array<[angleDeg: number, length: number]> = [
  [-100, 25],
  [-70, 15],
  [-42, 27],
  [-14, 14.5],
  [12, 23],
  [38, 13.5],
  [66, 22],
  [96, 15],
  [124, 20],
  [154, 13],
  [196, 12],
  [234, 17],
];
const INNER_RADIUS = 7.5;

function burstPath(): string {
  const { x: cx, y: cy } = BURST_CENTER;
  const pt = (deg: number, r: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}`;
  };
  let d = `M${pt(SPIKES[0][0], SPIKES[0][1])}`;
  for (let i = 0; i < SPIKES.length; i++) {
    const [a1] = SPIKES[i];
    const [a2raw, r2] = SPIKES[(i + 1) % SPIKES.length];
    const a2 = a2raw < a1 ? a2raw + 360 : a2raw;
    const mid = (a1 + a2) / 2;
    d += ` Q${pt(mid, INNER_RADIUS)} ${pt(a2, r2)}`;
  }
  return `${d}Z`;
}

export const BURST = burstPath();

export const LETTERS = [
  // L
  'M0 0H7V17H15V24H0Z',
  // U
  'M17.5 0H24V16.2Q24 17.8 26 17.8Q28 17.8 28 16.2V0H34.5V16.6Q34.5 24 26 24Q17.5 24 17.5 16.6Z',
  // M
  'M37 24V0H44L49 8.6L54 0H61V24H54.5V12.6L49 20.4L43.5 12.6V24Z',
  // I
  'M63.5 0H70V24H63.5Z',
  // O (outer)
  'M80.5 0H89.5Q95.5 0 95.5 6V18Q95.5 24 89.5 24H80.5Q74.5 24 74.5 18V6Q74.5 0 80.5 0Z',
];
// The O's counter, punched through the letter and the burst behind it
export const O_COUNTER = 'M83.2 6.6H86.8Q88.6 6.6 88.6 8.4V15.6Q88.6 17.4 86.8 17.4H83.2Q81.4 17.4 81.4 15.6V8.4Q81.4 6.6 83.2 6.6Z';

/** The SVG viewBox the wordmark is drawn in: [x, y, width, height]. */
export const LOGO_VIEWBOX = [-6, -15, 124, 54] as const;
/** Horizontal shift and shear (degrees) applied to the whole wordmark. */
export const LOGO_SHIFT_X = 5;
export const LOGO_SKEW_DEG = -13;
