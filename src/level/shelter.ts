/**
 * Roofed space for the rain (L-10). The rain is a screen overlay, so it falls on a camera that is
 * inside a house as well as one in the street. A building's kit footprint is the only roofed
 * volume the layers know (the player cannot enter one; a cutscene shot can sit inside), so the
 * footprints double as shelters: a camera point inside one, below its roof line, is under cover.
 * Pure: no three, no engine.
 */

/** A roofed box in map space: centre, half extents and the heading it is rotated by. */
export interface ShelterBox {
  /** Centre of the box, map metres (y is the middle of the box). */
  x: number;
  y: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
  /** Rotation about +Y, radians (the kit placement's `rotY`). */
  rotY: number;
}

/** True when the point is inside the box, `margin` metres of slack on every side. */
export function insideShelter(
  p: { x: number; y: number; z: number },
  box: ShelterBox,
  margin = 0,
): boolean {
  if (Math.abs(p.y - box.y) > box.hy + margin) return false;
  const dx = p.x - box.x;
  const dz = p.z - box.z;
  // The inverse of the placement's three.js rotation about +Y (x' = x cos + z sin, z' = -x sin + z cos).
  const c = Math.cos(box.rotY);
  const s = Math.sin(box.rotY);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) <= box.hx + margin && Math.abs(lz) <= box.hz + margin;
}

/** True when the point is inside any of the boxes. */
export function isSheltered(
  p: { x: number; y: number; z: number },
  boxes: readonly ShelterBox[],
  margin = 0,
): boolean {
  for (const b of boxes) if (insideShelter(p, b, margin)) return true;
  return false;
}

/**
 * The environment's rain-cover hook, when this build has one. The weather layer lives with the
 * engine; until it offers `setShelter(covered)` (fade rain and snow out, keep the sky), the
 * level does nothing about indoor rain and the call is skipped.
 */
export interface ShelterTarget {
  setShelter?: (covered: boolean) => void;
}

/** Reports a change of cover once per change. Returns false when the target has no hook. */
export function createShelterReporter(target: ShelterTarget): {
  update(covered: boolean): void;
  readonly covered: boolean;
  readonly hooked: boolean;
} {
  let covered = false;
  return {
    update(next) {
      if (next === covered) return;
      covered = next;
      target.setShelter?.(next);
    },
    get covered() {
      return covered;
    },
    get hooked() {
      return typeof target.setShelter === 'function';
    },
  };
}
