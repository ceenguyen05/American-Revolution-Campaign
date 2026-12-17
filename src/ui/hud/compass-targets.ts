/**
 * Objective and marker pips on the compass strip. DOM free. The level owns the list of what is
 * shown (the markers a mission has switched on); the HUD only reads it. Heading follows ADR 0003:
 * 0 is north (-z), angles grow clockwise, so +x is east.
 */

/**
 * Whose mark this is. Shape and a word say it, never colour alone: a diamond is a place (the
 * default), a circle a friend, a triangle a foe.
 */
export type TargetSide = 'friend' | 'foe';

export interface CompassTarget {
  id: string;
  label: string;
  x: number;
  z: number;
  /** Absent for a place or an objective. */
  side?: TargetSide;
}

/** The compass target for a mission marker standing at `p`; the marker's `side` carries over. */
export function compassTargetFor(
  marker: { id: string; label: string; side?: TargetSide },
  p: { x: number; z: number },
): CompassTarget {
  return {
    id: marker.id,
    label: marker.label,
    x: p.x,
    z: p.z,
    ...(marker.side ? { side: marker.side } : {}),
  };
}

/** The glyph drawn on the strip for a target. */
export const SIDE_GLYPH: Readonly<Record<TargetSide | 'place', string>> = {
  place: '\u25C6',
  friend: '\u25CF',
  foe: '\u25B2',
};

/** The word that goes with the glyph, in the goal line and the pip's title. */
export const SIDE_WORD: Readonly<Record<TargetSide, string>> = { friend: 'Friend', foe: 'Foe' };

/** "Foe: Redcoat patrol", or the plain label for a place. */
export function targetLabel(t: Pick<CompassTarget, 'label' | 'side'>): string {
  return t.side ? `${SIDE_WORD[t.side]}: ${t.label}` : t.label;
}

export type CompassSource = () => readonly CompassTarget[];

let source: CompassSource | null = null;

/** The level sets this when it assembles a mission and clears it (null) when it is torn down. */
export function setCompassSource(next: CompassSource | null): void {
  source = next;
}

export function getCompassSource(): CompassSource | null {
  return source;
}

export interface TargetBearing {
  /** Degrees from where the player looks: negative is left, positive is right, in (-180, 180]. */
  rel: number;
  /** Flat distance, metres. */
  dist: number;
}

/** Bearing of a target from the player, relative to the heading (degrees). */
export function targetBearing(
  headingDeg: number,
  px: number,
  pz: number,
  tx: number,
  tz: number,
): TargetBearing {
  const dx = tx - px;
  const dz = tz - pz;
  const abs = (Math.atan2(dx, -dz) * 180) / Math.PI;
  let rel = abs - headingDeg;
  rel = ((((rel + 180) % 360) + 360) % 360) - 180;
  if (rel === -180) rel = 180;
  return { rel, dist: Math.hypot(dx, dz) };
}

/** Short distance text: whole metres under a kilometre, then tenths of a kilometre. */
export function distanceText(m: number): string {
  if (!Number.isFinite(m)) return '';
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(1)} km`;
}
