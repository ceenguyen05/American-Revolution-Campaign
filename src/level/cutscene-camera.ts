/**
 * Cutscene camera (L-01). The mission's cutscenes are shot lists (`from`, `lookAt`, optional
 * `to`, `seconds`); the mission host times them on sim time and holds the player. This moves the
 * rendered camera along the shots while one plays, and hands the camera back to the player when
 * it ends. Pure shot maths first (unit tested), then a small controller.
 *
 * Heights: a position given as a vector has its `y` read as metres above the ground there, the
 * way the scripts write them ("from (170, 2, -60)" is two metres up). A marker or zone id
 * resolves to its centre at head height.
 */
import type { CutsceneDef, MissionDef, Vec3 } from '../missions/schema';
import { zoneCentre } from './interact';

export interface ShotPose {
  /** Camera position. */
  x: number;
  y: number;
  z: number;
  /** Look-at point. */
  lx: number;
  ly: number;
  lz: number;
}

export interface ResolvedShot {
  seconds: number;
  from: Vec3;
  to: Vec3;
  look: Vec3;
}

/** A shot end as a world point. */
export type Resolver = (at: string | Vec3, isLook: boolean) => Vec3 | null;

/** Resolver over a mission's maps: marker and zone ids to their centres, vectors above ground. */
export function makeResolver(
  def: MissionDef,
  groundAt: (x: number, z: number) => number,
): Resolver {
  const maps = [def.map, ...(def.stages ?? []).map((s) => s.map)];
  const centre = (id: string): { x: number; z: number } | null => {
    for (const map of maps) {
      const marker = map.markers.find((m) => m.id === id);
      if (marker) {
        if (typeof marker.at !== 'string') return { x: marker.at.x, z: marker.at.z };
        const zone = map.zones.find((z) => z.id === marker.at);
        if (zone) return zoneCentre(zone);
      }
      const zone = map.zones.find((z) => z.id === id);
      if (zone) return zoneCentre(zone);
    }
    return null;
  };
  return (at, isLook) => {
    if (typeof at === 'string') {
      const c = centre(at);
      return c ? { x: c.x, y: groundAt(c.x, c.z) + (isLook ? 1.6 : 1.7), z: c.z } : null;
    }
    return { x: at.x, y: groundAt(at.x, at.z) + at.y, z: at.z };
  };
}

/** The cutscene's shots resolved to world points; shots with an unresolvable end are skipped. */
export function resolveShots(cut: CutsceneDef, resolve: Resolver): ResolvedShot[] {
  const out: ResolvedShot[] = [];
  for (const s of cut.shots) {
    const from = resolve(s.from, false);
    const look = resolve(s.lookAt, true);
    const to = s.to === undefined ? from : resolve(s.to, false);
    if (!from || !look || !to) continue;
    out.push({ seconds: s.seconds, from, to, look });
  }
  return out;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** The camera pose `t` seconds into the cutscene, or null once it is over. */
export function poseAt(shots: readonly ResolvedShot[], t: number): ShotPose | null {
  let start = 0;
  for (const s of shots) {
    if (t < start + s.seconds) {
      const k = s.seconds > 0 ? smooth((t - start) / s.seconds) : 0;
      return {
        x: s.from.x + (s.to.x - s.from.x) * k,
        y: s.from.y + (s.to.y - s.from.y) * k,
        z: s.from.z + (s.to.z - s.from.z) * k,
        lx: s.look.x,
        ly: s.look.y,
        lz: s.look.z,
      };
    }
    start += s.seconds;
  }
  return null;
}

export function totalSeconds(shots: readonly ResolvedShot[]): number {
  return shots.reduce((sum, s) => sum + s.seconds, 0);
}
