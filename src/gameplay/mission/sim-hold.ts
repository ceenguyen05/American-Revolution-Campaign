/**
 * Holding the simulation behind a reason (E-24): a loading screen is up, the first frame is not
 * revealed yet. Unlike the pause menu it nests by reason, so two holders never release each
 * other's hold. The hold sets the engine's sim speed to 0 (`time.setScaleOverride`), so the
 * fixed-step loop takes no steps while real time, the UI and the renderer run on; the speed that
 * was set before the first hold comes back with the last release. Lives here, in a lazy chunk,
 * so the main chunk carries none of it. (A test that steps by hand ignores the speed: the
 * mission host checks its own hold as well.)
 */
import type { Engine } from '../../core/engine';

interface Holds {
  reasons: Set<string>;
  /** The speed override in force before the first hold. */
  before: number | null;
}

const held = new WeakMap<Engine, Holds>();

/** Sets or releases the hold `reason`. Returns whether the set of holds changed. */
export function holdSim(engine: Engine, reason: string, on: boolean): boolean {
  let h = held.get(engine);
  if (!h) {
    h = { reasons: new Set(), before: null };
    held.set(engine, h);
  }
  if (on === h.reasons.has(reason)) return false;
  if (on) {
    if (h.reasons.size === 0) {
      h.before = engine.time.scaleOverride;
      engine.time.setScaleOverride(0);
    }
    h.reasons.add(reason);
  } else {
    h.reasons.delete(reason);
    if (h.reasons.size === 0) engine.time.setScaleOverride(h.before);
  }
  engine.bus.emit('time.hold', { reason, held: on });
  return true;
}

/** The reasons the simulation is held for now (the pause menu is not one of them). */
export function simHolds(engine: Engine): string[] {
  return [...(held.get(engine)?.reasons ?? [])];
}
