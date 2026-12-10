import type { Condition, FlagValue, MissionStatName, ObjectiveState } from './schema';

/** What condition evaluation reads. The runtime implements it over its live state. */
export interface ConditionFacts {
  flag(id: string): FlagValue | undefined;
  objective(id: string): ObjectiveState;
  /** Option id, null for hesitate, undefined if the node has not resolved. */
  choice(node: string): string | null | undefined;
  inZone(zone: string, who: string): boolean;
  actorDead(actor: string): boolean;
  /** 0–1, or undefined if the engine has not reported this group's strength. */
  groupStrength(group: string): number | undefined;
  /** Seconds left, 0 = elapsed, undefined = not running. */
  timer(id: string): number | undefined;
  dialogueDone(id: string): boolean;
  interacted(target: string): boolean;
  playerDead(): boolean;
  playerMounted(): boolean;
  detections(): number;
  shotsFired(): number;
  /** Player's cartridge count for the current role. */
  rounds(): number;
  /** ADR 0015: aboard a boat and holding low (from the last `boatState` event). */
  boatLow(): boolean;
  /** E-20: the boat has swamped; men aboard now; the player's lantern is lit. Optional for older fakes. */
  boatSwamped?(): boolean;
  boatLoad?(): number;
  lanternLit?(): boolean;
  /** ADR 0018: a mission stat's count so far (`MissionStats`). */
  stat(name: MissionStatName): number;
  /** E-11a: an NPC (`by`: actor or group id; omitted = any) has the player spotted now. */
  spotted(by?: string): boolean;
  /** E-21b: a mission meter's value 0 to 1 (0 for an unknown id). Optional for older fakes. */
  meter?(id: string): number;
}

const EPS = 1e-9;

/**
 * Evaluates one condition. Pure and allocation-free; the semantics are the runtime's
 * contract with mission data (see ADR 0003 and the E-06 notes in docs/workers):
 * - `flag` without `equals` is truthy (true, non-zero, non-empty); an unset flag is false,
 *   and `equals: false` also matches an unset flag.
 * - `groupDefeated`: at least `fraction` (default 1) of the group is gone.
 * - `timerElapsed`: started and run down to 0 on the mission clock.
 * - `interact`, `dialogueDone`, `detected`, `playerFired` are sticky ("has happened").
 * - `flagAtLeast` treats an unset or non-numeric flag as 0.
 * - `meter` is live: true while the value is at least `atLeast` and at most `atMost`.
 * - `stat` reads the live count (`losses`, `detections`, `shotsFired`, `shotsHit`); stats
 *   only grow during a run, so it stays true once reached (a checkpoint restore rewinds it).
 */
export function evaluateCondition(c: Condition, f: ConditionFacts): boolean {
  switch (c.kind) {
    case 'flag': {
      const v = f.flag(c.flag);
      if (c.equals === undefined) return v !== undefined && v !== false && v !== 0 && v !== '';
      if (v === undefined) return c.equals === false;
      return v === c.equals;
    }
    case 'objective':
      return f.objective(c.objective) === c.state;
    case 'choice':
      return f.choice(c.node) === c.option;
    case 'inZone':
      return f.inZone(c.zone, c.who ?? 'player');
    case 'actorDead':
      return f.actorDead(c.actor);
    case 'groupDefeated': {
      const remaining = f.groupStrength(c.group);
      if (remaining === undefined) return false;
      return 1 - remaining >= (c.fraction ?? 1) - EPS;
    }
    case 'timerElapsed':
      return f.timer(c.timer) === 0;
    case 'dialogueDone':
      return f.dialogueDone(c.dialogue);
    case 'interact':
      return f.interacted(c.target);
    case 'playerDead':
      return f.playerDead();
    case 'playerMounted':
      return f.playerMounted() === c.mounted;
    case 'detected':
      return f.detections() > 0;
    case 'playerFired':
      return f.shotsFired() > 0;
    case 'ammoAtMost':
      return f.rounds() <= c.rounds;
    case 'boatLow':
      return f.boatLow();
    case 'boatSwamped':
      return f.boatSwamped?.() ?? false;
    case 'boatLoadAtLeast':
      return (f.boatLoad?.() ?? 0) >= c.load;
    case 'lanternLit':
      return f.lanternLit?.() ?? false;
    case 'stat':
      return f.stat(c.stat) >= c.atLeast;
    case 'spotted':
      return f.spotted(c.by);
    case 'meter': {
      const v = f.meter?.(c.meter) ?? 0;
      return (
        (c.atLeast === undefined || v >= c.atLeast - EPS) &&
        (c.atMost === undefined || v <= c.atMost + EPS)
      );
    }
    case 'flagAtLeast': {
      const v = f.flag(c.flag);
      return (typeof v === 'number' ? v : 0) >= c.value;
    }
    case 'all':
      for (const sub of c.of) if (!evaluateCondition(sub, f)) return false;
      return true;
    case 'any':
      for (const sub of c.of) if (evaluateCondition(sub, f)) return true;
      return false;
    case 'not':
      return !evaluateCondition(c.of, f);
  }
}
