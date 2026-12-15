/**
 * What the level tells the ears: the kind of ground under a point (for footsteps and hooves) and
 * whether a building stands between a sound and the listener (to muffle it). Pure maths over the
 * ground mask and the building boxes; assemble.ts registers them as `level.surfaceAt` and
 * `level.occluded`.
 */
import type { GroundMaskData } from '../render/terrain/ground-shade';
import { footprintDistance, type Footprint } from './ground-mask';
import { insideShelter, type ShelterBox } from './shelter';

/** What the audio layer maps onto its own surfaces and the mission's weather. */
export type GroundKind = 'road' | 'yard' | 'green' | 'wood';

/** The ground under a point, or null where the level has no opinion (open country). */
export function groundKindAt(
  mask: GroundMaskData | null,
  floors: readonly Footprint[],
  x: number,
  z: number,
): GroundKind | null {
  for (const f of floors) if (footprintDistance(x, z, f) <= 0) return 'wood';
  if (!mask) return null;
  const i = Math.floor((x - mask.originX) / mask.cell);
  const j = Math.floor((z - mask.originZ) / mask.cell);
  if (i < 0 || j < 0 || i >= mask.width || j >= mask.depth) return null;
  const k = (j * mask.width + i) * 4;
  const d = mask.data;
  // Channels: road, trodden, green, no blades (walls and water beds also set the last).
  if (d[k]! > 128) return 'road';
  if (d[k + 1]! > 110) return 'yard';
  if (d[k + 2]! > 128) return 'green';
  return null;
}

/** Does the 2D segment a to b cross the box (slab test in the box's own frame)? */
function crosses(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  box: ShelterBox,
  margin: number,
): boolean {
  const c = Math.cos(box.rotY);
  const s = Math.sin(box.rotY);
  const toLocal = (x: number, z: number): [number, number] => {
    const dx = x - box.x;
    const dz = z - box.z;
    return [dx * c - dz * s, dx * s + dz * c];
  };
  const [x0, z0] = toLocal(ax, az);
  const [x1, z1] = toLocal(bx, bz);
  const hx = box.hx + margin;
  const hz = box.hz + margin;
  let t0 = 0;
  let t1 = 1;
  for (const [p, d, h] of [
    [x0, x1 - x0, hx],
    [z0, z1 - z0, hz],
  ] as const) {
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(p) > h) return false;
      continue;
    }
    let ta = (-h - p) / d;
    let tb = (h - p) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  return true;
}

/**
 * True when a building stands between the listener and the source, so a musket across the street
 * is dull. Both inside the same building is a room, not a wall. A source above a roof line with
 * the listener above it too is clear.
 */
export function occludedBy(
  boxes: readonly ShelterBox[],
  listener: { x: number; y: number; z: number },
  source: { x: number; y: number; z: number },
): boolean {
  for (const b of boxes) {
    const top = b.y + b.hy;
    if (listener.y > top && source.y > top) continue;
    const inA = insideShelter(listener, b);
    const inB = insideShelter(source, b);
    if (inA && inB) continue;
    if (inA || inB || crosses(listener.x, listener.z, source.x, source.z, b, 0)) return true;
  }
  return false;
}
