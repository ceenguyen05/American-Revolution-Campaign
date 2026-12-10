/**
 * Horse hit numbers (E-10b, ADR 0016 D-33: the player's horse can be shot down). Every value
 * is tagged:
 * - S: sourced (the source is named beside it);
 * - G: a design choice, tuned by feel and by the exposure test in
 *   tests/unit/gameplay-horse-hit.test.ts, adjustable in the Horse debug panel.
 *
 * What the sources give is qualitative, and it sets the shape of the model:
 * - A horse is a bigger target than its rider and is hit at least as often. Washington at
 *   the Monongahela had "four bullets through my coat, and two horses shot under me";
 *   Braddock had four (docs/research/battles/monongahela.md: Washington [5], Braddock [1][2]).
 *   So the horse's hit zones are large and sit under and in front of the rider's.
 * - A hit horse is not always a dead one, and riders were shot from horses that carried on
 *   (Fraser at Bemis Heights, a ball "cut his horse's crupper", bemis-heights.md, Fraser row; the
 *   officer at Fiske Hill fell "and the horse took fright", lexington-concord.md [21]). So a
 *   body hit wounds more often than it kills, and wounds add up.
 * - Herkimer's horse was killed in the first minutes at Oriskany (oriskany.md [1]): an
 *   ambush at short range kills horses quickly. Damage scales with the ball's range by the
 *   same row 29 multiplier the NPC and player wounds use (weapons-and-tactics.md 6.1, S).
 */

export const HORSE_ZONES = ['head', 'neck', 'body', 'legs'] as const;
export type HorseZone = (typeof HORSE_ZONES)[number];

export interface HorseZoneTuning {
  /** Chance one ball at point blank kills outright (scaled by row 29 with a floor). */
  fatal: number;
  /** Wound added by one ball at point blank (times row 29 and the spread); 1 = dead. */
  wound: number;
}

export interface HorseHitTuning {
  zones: Record<HorseZone, HorseZoneTuning>;
  /** Spread of a ball's wound (min..max times the zone wound): where it lodged. G. */
  spreadMin: number;
  spreadMax: number;
  /**
   * The fatal chance scales by max(floor, row 29 damage). G: row 29 measures the wound
   * cavity in a man; a ball that reaches a horse at volley range still carries enough to
   * bring it down, so the floor is high.
   */
  fatalFloor: number;
  /** Each point of wound takes this share off the horse's top speed. G. */
  woundSlow: number;
  /** A leg hit faster than this stumbles the horse (a stumble, never a counted fall). G. */
  legStumbleSpeed: number;
  /** NPC balls strike a riderless horse too (false: only while the player rides). G. */
  riderlessTarget: boolean;
  /** After the killing shot the rider stays up this long while the horse goes down, s. G. */
  throwDelay: number;
  /** Rider thrown: how far to the off side and how far forward at speed, m. G. */
  throwSide: number;
  throwForward: number;
  /** Knock-down: move, fire and interact locked this long, s (D-33 brief: 1 to 1.5). G. */
  lockSeconds: number;
  /** Mouse look locked for the first part of it, s. G. */
  lookLockSeconds: number;
  /** View kick on landing: pitch (down -) and roll, degrees. G. */
  kickPitchDeg: number;
  kickRollDeg: number;
  /** A dead horse slides to a stop at this rate, m/s². G. */
  deathBrake: number;
  /** The horse goes from standing to lying in this long, then lies still, s. G. */
  collapseSeconds: number;
}

export const HORSE_HIT: HorseHitTuning = {
  zones: {
    // G. Brain or upper neck: usually drops the horse where it stands.
    head: { fatal: 0.7, wound: 0.8 },
    // G. Large vessels; often down within moments, otherwise a heavy wound.
    neck: { fatal: 0.4, wound: 0.55 },
    // G (anchored on row 28's 25 % fatal share for men, weapons-and-tactics.md 6.1, S).
    // Chest and barrel: the common hit; it wounds more often than it drops the horse
    // (Fraser, Fiske Hill above). Two or three body hits at volley range bring it down.
    body: { fatal: 0.25, wound: 0.4 },
    // G. A ball through a leg lames but does not kill; at speed the horse stumbles.
    legs: { fatal: 0, wound: 0.3 },
  },
  spreadMin: 0.6,
  spreadMax: 1.15,
  fatalFloor: 0.8,
  woundSlow: 0.45,
  legStumbleSpeed: 3.8,
  riderlessTarget: false,
  throwDelay: 0.35,
  throwSide: 1.4,
  throwForward: 0.8,
  lockSeconds: 1.25,
  lookLockSeconds: 0.5,
  kickPitchDeg: -9,
  kickRollDeg: 14,
  deathBrake: 9,
  collapseSeconds: 0.6,
};
