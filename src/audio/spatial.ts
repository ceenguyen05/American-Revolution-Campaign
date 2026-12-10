/**
 * Where a mission's markers and zones sit in the world, for positional `playSound`. Built
 * from the MapDef of each stage (the first stage is `start`, ADR 0012 / schema `START_STAGE`).
 */
import {
  START_STAGE,
  type MapDef,
  type MissionDef,
  type Vec3,
  type ZoneDef,
} from '../missions/schema';

export interface PositionLookup {
  /** World position of a marker or zone id in `stage` (default: the stage the mission is in). */
  resolve(id: string, stage?: string): Vec3 | null;
}

/** Centre of a zone; a polygon's centre is the mean of its points. */
export function zoneCenter(zone: ZoneDef): Vec3 {
  if (zone.shape === 'polygon') {
    const n = Math.max(1, zone.points.length);
    let x = 0;
    let z = 0;
    for (const p of zone.points) {
      x += p.x;
      z += p.z;
    }
    return { x: x / n, y: zone.minY ?? 0, z: z / n };
  }
  return { ...zone.center };
}

/** Marker and zone positions for one map. A marker wins over a zone of the same id. */
export function mapPositions(map: MapDef): Map<string, Vec3> {
  const out = new Map<string, Vec3>();
  for (const z of map.zones) out.set(z.id, zoneCenter(z));
  for (const m of map.markers) {
    if (typeof m.at === 'string') {
      const z = out.get(m.at);
      if (z) out.set(m.id, z);
    } else out.set(m.id, { ...m.at });
  }
  return out;
}

/**
 * `currentStage` says which stage is active; ids are looked up there first, then in the
 * first stage, then anywhere.
 */
export function createPositionLookup(
  def: Pick<MissionDef, 'map' | 'stages'>,
  currentStage: () => string = () => START_STAGE,
): PositionLookup {
  const byStage = new Map<string, Map<string, Vec3>>();
  byStage.set(START_STAGE, mapPositions(def.map));
  for (const s of def.stages ?? []) byStage.set(s.id, mapPositions(s.map));
  return {
    resolve(id, stage) {
      const want = stage ?? currentStage();
      const hit = byStage.get(want)?.get(id) ?? byStage.get(START_STAGE)?.get(id);
      if (hit) return hit;
      for (const m of byStage.values()) {
        const v = m.get(id);
        if (v) return v;
      }
      return null;
    },
  };
}
