/**
 * Interaction model (L-01): which marker or person the player can use right now. Pure functions.
 *
 * The mission data names what can be used with `{ kind: 'interact', target }` conditions
 * (M11's `m-roll` and `m-musket`, M10's doors and the friend, M12's Hosmer and the wounded). A
 * target is a marker id (a place, usable while the runtime shows that marker) or an actor id (a
 * person, usable while they are in reach). The player presses the interact key within reach and
 * roughly facing the target; the level layer then pushes `{ type: 'interact', target }` to the
 * mission runtime, which decides what that means.
 */
import type { MissionDef, ZoneDef } from '../missions/schema';

export interface InteractTarget {
  id: string;
  kind: 'marker' | 'actor';
  /** Position of a marker (actors move: read their position live). */
  x: number;
  z: number;
  /** Prompt line ("Take the company roll"). */
  prompt: string;
}

/** Furthest the player can be from a target to use it, metres. */
export const INTERACT_REACH = 2.6;
/** The same from the saddle: a rider stops a horse's length from a door, metres. */
export const MOUNTED_INTERACT_REACH = 7;
/** Half the width of the cone in front of the player in which a target counts, radians. */
export const INTERACT_HALF_ANGLE = (75 * Math.PI) / 180;

/** Every `interact` target the mission's conditions name, deduplicated, in first-seen order. */
export function interactIds(def: MissionDef): string[] {
  const found = new Set<string>();
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const n of node) walk(n);
      return;
    }
    if (node && typeof node === 'object') {
      const o = node as Record<string, unknown>;
      if (o['kind'] === 'interact' && typeof o['target'] === 'string') found.add(o['target']);
      for (const k of Object.keys(o)) walk(o[k]);
    }
  };
  walk(def.objectives);
  walk(def.triggers);
  walk(def.failConditions);
  walk(def.segments);
  walk(def.stages);
  return [...found];
}

/** Centre of a zone, for a marker that sits at a zone. */
export function zoneCentre(zone: ZoneDef): { x: number; z: number } {
  if (zone.shape === 'polygon') {
    const n = zone.points.length || 1;
    return {
      x: zone.points.reduce((s, p) => s + p.x, 0) / n,
      z: zone.points.reduce((s, p) => s + p.z, 0) / n,
    };
  }
  return { x: zone.center.x, z: zone.center.z };
}

/**
 * The mission's interact targets with their positions. Markers resolve against every map of the
 * mission (the main map and each stage's); a target that is neither a marker nor an actor is
 * dropped. `promptFor` lets the layout supply the line for a marker (its prop's prompt).
 */
export function interactTargets(
  def: MissionDef,
  promptFor: (marker: string) => string | undefined = () => undefined,
): InteractTarget[] {
  const maps = [def.map, ...(def.stages ?? []).map((s) => s.map)];
  const out: InteractTarget[] = [];
  for (const id of interactIds(def)) {
    let done = false;
    for (const map of maps) {
      const marker = map.markers.find((m) => m.id === id);
      if (!marker) continue;
      const at =
        typeof marker.at === 'string'
          ? (() => {
              const zone = map.zones.find((z) => z.id === marker.at);
              return zone ? zoneCentre(zone) : null;
            })()
          : { x: marker.at.x, z: marker.at.z };
      if (!at) continue;
      out.push({
        id,
        kind: 'marker',
        x: at.x,
        z: at.z,
        prompt: promptFor(id) ?? `Use ${marker.label.toLowerCase()}`,
      });
      done = true;
      break;
    }
    if (done) continue;
    const actor = def.actors.find((a) => a.id === id);
    if (actor) {
      out.push({ id, kind: 'actor', x: 0, z: 0, prompt: `Speak to ${actor.name}` });
    }
  }
  return out;
}

export interface PlayerPose {
  x: number;
  z: number;
  /** Radians, 0 = north (-z), clockwise. */
  heading: number;
}

/**
 * The target the player would use now: the nearest one inside the reach and the front cone.
 * `where` gives the live position of a target (actors move); null drops it (not shown, not
 * alive, not here).
 */
export function pickTarget(
  targets: readonly InteractTarget[],
  pose: PlayerPose,
  where: (t: InteractTarget) => { x: number; z: number } | null,
  reach = INTERACT_REACH,
): InteractTarget | null {
  const fx = Math.sin(pose.heading);
  const fz = -Math.cos(pose.heading);
  let best: InteractTarget | null = null;
  let bestD = Infinity;
  for (const t of targets) {
    const p = where(t);
    if (!p) continue;
    const dx = p.x - pose.x;
    const dz = p.z - pose.z;
    const d = Math.hypot(dx, dz);
    if (d > reach) continue;
    // Standing on top of it counts; otherwise it must be roughly ahead.
    if (d > 0.6) {
      const cos = (dx * fx + dz * fz) / d;
      if (Math.acos(Math.max(-1, Math.min(1, cos))) > INTERACT_HALF_ANGLE) continue;
    }
    if (d < bestD) {
      best = t;
      bestD = d;
    }
  }
  return best;
}
