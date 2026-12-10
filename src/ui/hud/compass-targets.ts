/**
 * Objective and marker pips on the compass strip. DOM free. The level owns the list of what is
 * shown (the markers a mission has switched on); the HUD only reads it. Heading follows ADR 0003:
 * 0 is north (-z), angles grow clockwise, so +x is east.
 */

export interface CompassTarget {
  id: string;
  label: string;
  x: number;
  z: number;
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
