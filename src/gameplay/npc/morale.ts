/**
 * Unit morale (E-11b), pure: one stress number per group and a three-state machine.
 *
 * - Every man the unit loses (killed, or wounded and down) adds `1 / count / breakAt`, so a
 *   unit that has lost its break share (row 39: regulars 35 to 40 percent, militia 15 to 25)
 *   reaches stress 1 and breaks. An officer of the same side falling nearby adds
 *   `officerShare / breakAt` (row 39: "officer loss adds 10 points").
 * - A bayonet charge coming on inside 50 m breaks men who do not stand to one (row 38:
 *   untried militia) at once, and shakes the rest (G).
 * - Stress starts to fall after `quiet` seconds without a loss.
 * - steady -> wavering at `waver`, -> broken at `break`; wavering -> steady below
 *   `waver - hysteresis`; broken -> wavering only below `rally`, with no enemy within
 *   `clearRange` and `rallyQuiet` quiet seconds (they "re-form on the next hill").
 * - A new order from the script steadies the unit to at most `orderReset` (officers
 *   restoring order): a broken unit given an order is wavering, not broken.
 */
import { MORALE } from './npc-combat-tuning';

export type Morale = 'steady' | 'wavering' | 'broken';

export interface MoraleState {
  stress: number;
  morale: Morale;
  /** Seconds since the last loss or shock. */
  quiet: number;
}

export type MoraleTuning = typeof MORALE;

export function freshMorale(): MoraleState {
  return { stress: 0, morale: 'steady', quiet: 0 };
}

/** One man lost out of `count` in a unit that breaks at `breakAt`. */
export function moraleLoss(m: MoraleState, count: number, breakAt: number): void {
  m.stress += 1 / Math.max(1, count) / Math.max(0.01, breakAt);
  m.quiet = 0;
}

/** An officer of the same side fell near the unit. */
export function moraleOfficer(m: MoraleState, breakAt: number, t: MoraleTuning = MORALE): void {
  m.stress += t.officerShare / Math.max(0.01, breakAt);
  m.quiet = 0;
}

/** A shock (a charge): `amount` of stress; enough to break when the unit does not stand. */
export function moraleShock(m: MoraleState, amount: number): void {
  m.stress += amount;
  m.quiet = 0;
}

/** A new order from the script. */
export function moraleOrder(m: MoraleState, t: MoraleTuning = MORALE): void {
  m.stress = Math.min(m.stress, t.orderReset);
  if (m.morale === 'broken') m.morale = m.stress >= t.waver ? 'wavering' : 'steady';
}

/**
 * Advances the clock and settles the state. `enemyNear`: an enemy inside `clearRange`.
 * Returns true when the state changed.
 */
export function stepMorale(
  m: MoraleState,
  dt: number,
  enemyNear: boolean,
  t: MoraleTuning = MORALE,
): boolean {
  m.quiet += dt;
  if (m.quiet > t.quiet) m.stress = Math.max(0, m.stress - t.decay * dt);
  const was = m.morale;
  m.morale = nextMorale(m, enemyNear, t);
  return m.morale !== was;
}

/** The state the unit's stress and clock call for now. */
export function nextMorale(m: MoraleState, enemyNear: boolean, t: MoraleTuning = MORALE): Morale {
  const s = m.stress;
  if (s >= t.break) return 'broken';
  switch (m.morale) {
    case 'broken':
      if (s < t.rally && !enemyNear && m.quiet >= t.rallyQuiet) return 'wavering';
      return 'broken';
    case 'wavering':
      return s < t.waver - t.hysteresis ? 'steady' : 'wavering';
    case 'steady':
      return s >= t.waver ? 'wavering' : 'steady';
  }
}
