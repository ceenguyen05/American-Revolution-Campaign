/**
 * Finds one mission definition in a loaded module. Used by tools/build-mission.mjs against
 * `src/missions/data/index.ts`, whose exact export shape is the historian's choice, so this
 * accepts the usual ones: an export that is a MissionDef, an array or record of them, a Map,
 * or a lookup function (`getMission(id)` / `missionById(id)` / `findMission(id)`).
 */

const isDef = (v) =>
  v !== null &&
  typeof v === 'object' &&
  typeof v.id === 'string' &&
  typeof v.schemaVersion === 'number';

/** Yields every MissionDef reachable from one exported value (one level of container). */
function* defsIn(value) {
  if (isDef(value)) {
    yield value;
  } else if (Array.isArray(value)) {
    for (const v of value) if (isDef(v)) yield v;
  } else if (value instanceof Map) {
    for (const v of value.values()) if (isDef(v)) yield v;
  } else if (value !== null && typeof value === 'object') {
    for (const v of Object.values(value)) if (isDef(v)) yield v;
  }
}

/** Returns `{ def, via }` or `{ error, available }`. */
export function pickMission(mod, id) {
  const available = new Set();
  for (const [name, value] of Object.entries(mod)) {
    if (typeof value === 'function') continue;
    for (const def of defsIn(value)) {
      available.add(def.id);
      if (def.id === id) return { def, via: name };
    }
  }
  for (const name of ['getMission', 'missionById', 'findMission']) {
    const fn = mod[name];
    if (typeof fn === 'function') {
      const def = fn(id);
      if (isDef(def)) return { def, via: `${name}()` };
    }
  }
  return {
    error: `mission "${id}" is not exported by src/missions/data/index.ts`,
    available: [...available].sort(),
  };
}
