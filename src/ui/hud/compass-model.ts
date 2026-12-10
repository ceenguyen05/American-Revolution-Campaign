/**
 * Compass strip model, DOM free (UI-04). Heading follows ADR 0003 section 7: 0 is north
 * (-z), the angle grows clockwise, radians. The strip is one fixed row of marks that the
 * view slides under a centre pointer, so a turn costs one style write.
 */

const TAU = Math.PI * 2;
export const RAD_TO_DEG = 180 / Math.PI;

/** Degrees shown on each side of the pointer. */
export const HALF_WINDOW_DEG = 60;
/** The strip is built from this many degrees before 0 to this many after 360. */
export const STRIP_MARGIN_DEG = 90;
/** Heading is written to the view in steps of this size (degrees). */
export const HEADING_STEP_DEG = 0.25;

/** Heading in radians to degrees in [0, 360). Non-finite input reads as north. */
export function headingDegrees(heading: number): number {
  if (!Number.isFinite(heading)) return 0;
  const turns = heading / TAU;
  const wrapped = (turns - Math.floor(turns)) * 360;
  return wrapped >= 360 ? 0 : wrapped;
}

/** Heading rounded to the view step, so tiny turns do not rewrite the DOM. */
export function quantizeHeading(deg: number): number {
  const q = Math.round(deg / HEADING_STEP_DEG) * HEADING_STEP_DEG;
  return q >= 360 ? 0 : q;
}

const WINDS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
] as const;

/** Sixteen-point wind name for a heading in degrees ("NNE"). */
export function windName(deg: number): string {
  const d = ((deg % 360) + 360) % 360;
  return WINDS[Math.round(d / 22.5) % 16] as string;
}

export type MarkKind = 'cardinal' | 'intercardinal' | 'major' | 'minor';

export interface CompassMark {
  /** Position on the strip in degrees, from -STRIP_MARGIN_DEG to 360 + STRIP_MARGIN_DEG. */
  deg: number;
  kind: MarkKind;
  /** Letter for cardinal and intercardinal marks, else empty. */
  label: string;
}

const CARDINAL_LETTER: Record<number, string> = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
const INTERCARDINAL_LETTER: Record<number, string> = {
  45: 'NE',
  135: 'SE',
  225: 'SW',
  315: 'NW',
};

/** Every mark of the strip, in order of position. Built once by the view. */
export function compassMarks(tickStepDeg = 5): CompassMark[] {
  const marks: CompassMark[] = [];
  const first = -Math.ceil(STRIP_MARGIN_DEG / tickStepDeg) * tickStepDeg;
  for (let deg = first; deg <= 360 + STRIP_MARGIN_DEG; deg += tickStepDeg) {
    const base = ((deg % 360) + 360) % 360;
    const cardinal = CARDINAL_LETTER[base];
    const inter = INTERCARDINAL_LETTER[base];
    if (cardinal) marks.push({ deg, kind: 'cardinal', label: cardinal });
    else if (inter) marks.push({ deg, kind: 'intercardinal', label: inter });
    else if (base % 15 === 0) marks.push({ deg, kind: 'major', label: '' });
    else marks.push({ deg, kind: 'minor', label: '' });
  }
  return marks;
}

/**
 * Where the strip sits for a heading, in degrees, relative to its left edge: the mark at
 * `h` lands under the pointer. The view multiplies this by its pixels per degree.
 */
export function stripShiftDeg(headingDeg: number): number {
  return headingDeg + STRIP_MARGIN_DEG - HALF_WINDOW_DEG;
}
