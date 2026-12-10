/**
 * Scripted input for deterministic playthroughs (`__game.input()` under `?test=1`, replays).
 * Frames are plain data, consumed one fixed step at a time, so the same script gives the
 * same result on any machine and at any frame rate. While a script is queued it replaces
 * keyboard and mouse input.
 */

export interface InputFrame {
  /** How many fixed steps this frame lasts (default 1). */
  steps?: number;
  /** Move axes, each -1..1: [right, forward]. */
  move?: readonly [number, number];
  /** Look change per step in degrees: [yaw (right is +), pitch (up is +)]. */
  look?: readonly [number, number];
  /** Keybind actions held during the frame, e.g. 'run', 'jump', 'crouch'. */
  hold?: readonly string[];
}

/** One step's worth of scripted input. */
export interface ScriptedStep {
  moveX: number;
  moveY: number;
  lookYawDeg: number;
  lookPitchDeg: number;
  hold: ReadonlySet<string>;
}

/** Longest script accepted in one call (10 minutes of sim). */
export const MAX_SCRIPT_STEPS = 36_000;

const clampAxis = (v: unknown): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : 0;
  return n < -1 ? -1 : n > 1 ? 1 : n;
};
const finite = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

interface Queued {
  step: ScriptedStep;
  remaining: number;
}

export class ScriptedInput {
  private readonly queue: Queued[] = [];
  private consumed = 0;

  /** True while queued frames remain. */
  get active(): boolean {
    return this.queue.length > 0;
  }

  /** Steps still queued. */
  get pendingSteps(): number {
    let n = 0;
    for (const q of this.queue) n += q.remaining;
    return n;
  }

  /** Steps consumed since creation. */
  get consumedSteps(): number {
    return this.consumed;
  }

  /** Appends frames. Throws on malformed input so a bad test fails loudly. */
  push(frames: readonly InputFrame[]): void {
    if (!Array.isArray(frames)) throw new TypeError('input(frames) needs an array');
    let total = this.pendingSteps;
    const add: Queued[] = [];
    for (const f of frames) {
      const steps = f.steps ?? 1;
      if (!Number.isInteger(steps) || steps < 1) {
        throw new RangeError('InputFrame.steps must be a positive integer');
      }
      total += steps;
      if (total > MAX_SCRIPT_STEPS)
        throw new RangeError(`scripts are capped at ${MAX_SCRIPT_STEPS} steps`);
      add.push({
        remaining: steps,
        step: {
          moveX: clampAxis(f.move?.[0]),
          moveY: clampAxis(f.move?.[1]),
          lookYawDeg: finite(f.look?.[0]),
          lookPitchDeg: finite(f.look?.[1]),
          hold: new Set((f.hold ?? []).map(String)),
        },
      });
    }
    this.queue.push(...add);
  }

  /** Takes the next step of input, or null when the script has run out. */
  next(): ScriptedStep | null {
    const head = this.queue[0];
    if (!head) return null;
    head.remaining--;
    if (head.remaining <= 0) this.queue.shift();
    this.consumed++;
    return head.step;
  }

  clear(): void {
    this.queue.length = 0;
  }
}
