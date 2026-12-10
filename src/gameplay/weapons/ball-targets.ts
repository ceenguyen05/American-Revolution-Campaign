/**
 * Extra targets for NPC balls (E-10b), beside walls, ground, NPC bodies and the player: the
 * player's horse today. A target registers on the engine it lives in; the NPC system hands
 * the engine's live list to its combat, so neither lazy chunk imports the other and the
 * order in which they load does not matter.
 *
 * `cast` tests one ball chord (origin, unit direction, length) and returns the entry
 * distance and a part index (0 .. BALL_TARGET_PARTS - 1, the target's own zone numbering);
 * `struck` is told of the hit in the same step, after every ball has moved.
 */
import type { Vec3Like } from './ballistics';

export interface BallTargetHit {
  /** Who fired ('player', an actor or group id). */
  owner: string;
  point: Vec3Like;
  /** Row 29 damage multiplier at the range the ball flew. */
  damage: number;
}

export interface BallTarget {
  readonly id: string;
  cast(o: Vec3Like, d: Vec3Like, max: number): { distance: number; part: number } | null;
  struck(part: number, hit: BallTargetHit): void;
}

/** Parts one target may number (the handle encoding leaves room for this many). */
export const BALL_TARGET_PARTS = 1000;

const lists = new WeakMap<object, BallTarget[]>();

/** The live target list of `owner` (an engine); the same array every call. */
export function ballTargets(owner: object): BallTarget[] {
  let list = lists.get(owner);
  if (!list) {
    list = [];
    lists.set(owner, list);
  }
  return list;
}

/** Registers `target` on `owner`; returns the remover. */
export function addBallTarget(owner: object, target: BallTarget): () => void {
  const list = ballTargets(owner);
  list.push(target);
  return () => {
    const i = list.indexOf(target);
    if (i >= 0) list.splice(i, 1);
  };
}
