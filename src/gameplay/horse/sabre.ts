/**
 * The rider's sabre (E-33): a mounted player cuts at foot soldiers (and other riders) from the
 * saddle with the `melee` key (F, the same press as the butt stroke on foot). Pure swing clock
 * from `ButtStroke` (butt-stroke.ts) with sabre numbers; the reach test is the same
 * `buttReach`, run by the NPC layer (`strikeByPlayer`, weapon 'sabre') through the striker the
 * scene gives it (`PlayerMusket.strikeMelee`).
 *
 * Numbers (G; the sources give no cut rate, only that cavalry caught loose infantry in the open
 * and a formed line that held beat it): wind-up 0.28 s, recovery 0.5 s, 0.5 s before the next
 * (a 1.3 s cycle, a little quicker than the bayonet's 1.5 s), reach 2.1 m from the saddle to
 * the foe's body surface, 75 degrees either side of where the player looks (a cut sweeps wide),
 * foe within 1.4 m of the horse's ground height. What a landed cut does is `SABRE_BLOW`.
 *
 * The press: while seated the player's musket leaves `melee` alone (player-musket.ts), so the
 * saddle reads it here, from the scripted step or the device. A press under a mission lock is
 * dropped, never replayed. It works at any gait; a dead or fallen horse refuses it.
 */
import type { ControlLocks } from '../../core/controls';
import type { Engine } from '../../core/engine';
import type { Player } from '../player/player';
import { BUTT_TUNING, ButtStroke, type ButtReach, type ButtTuning } from '../weapons/butt-stroke';
import type { MeleeWeapon } from '../weapons/bayonet';
import type { MeleeHit } from '../weapons/player-musket';

/** The rider's cut, as a swing. */
export const SABRE_TUNING: ButtTuning = {
  ...BUTT_TUNING,
  windup: 0.28,
  recover: 0.5,
  cooldown: 0.5,
  reach: 2.1,
  arcDeg: 75,
  height: 1.4,
};

/**
 * Does a source other than `source` hold the fire lock (a cutscene, a choice card)? The rider's
 * own lock (the saddle stows the musket) does not count. Reads the lock table from here so the
 * entry chunk stays as it was; a module-level visitor, so no per-step allocation.
 */
let besidesFound = false;
let besidesSource = '';
function visitLock(l: { fire: boolean }, source: string): void {
  if (l.fire && source !== besidesSource) besidesFound = true;
}
export function fireLockedBesides(controls: ControlLocks, source: string): boolean {
  if (!controls.fireLocked) return false;
  besidesFound = false;
  besidesSource = source;
  (controls as unknown as { locks: Map<string, { fire: boolean }> }).locks.forEach(visitLock);
  return besidesFound;
}

/** Why a press was refused. */
export type SabreBlock = 'afoot' | 'locked' | 'down' | 'busy';

/** What a blow is run against (PlayerMusket.strikeMelee, or a test stub). */
export type SabreStriker = (
  x: number,
  y: number,
  z: number,
  heading: number,
  reach: ButtReach,
  weapon: MeleeWeapon,
) => MeleeHit | null;

/** The saddle as the swing reads it this step. */
export interface SabreContext {
  mounted: boolean;
  /** Another system holds the player's fire control (a cutscene, a choice card). */
  locked: boolean;
  /** The horse is down or dead. */
  down: boolean;
  /** Saddle position (x, z) and the horse's ground height, m; where the player looks, radians. */
  x: number;
  y: number;
  z: number;
  heading: number;
}

export interface SabreView {
  phase: string;
  /** 0..1 through the swing, 0 idle. */
  progress: number;
  cooldown: number;
  swings: number;
  hits: number;
  lastHit: MeleeHit | null;
  lastBlocked: SabreBlock | null;
}

export class Sabre {
  readonly stroke = new ButtStroke(SABRE_TUNING);
  /** Where a landed blow goes; none = every cut meets air. */
  striker: SabreStriker | null = null;
  lastHit: MeleeHit | null = null;
  lastBlocked: SabreBlock | null = null;
  private pending = false;
  private prevHeld = false;

  constructor(
    private readonly engine: Engine,
    private readonly player: Player | null,
  ) {}

  /** Test hook and debug button: the next step sees a `melee` press. */
  press(): void {
    this.pending = true;
  }

  /** One fixed step. */
  step(dt: number, c: SabreContext): void {
    const edge = c.mounted ? this.readPress() : this.drop();
    if (!c.mounted) {
      if (this.stroke.busy) this.stroke.reset();
      return;
    }
    if (edge) this.tryStart(c);
    if (c.down && this.stroke.busy) this.stroke.reset();
    // The clock allocates its event list each step, so an idle saddle does not run it.
    if (!this.stroke.busy && this.stroke.cooldown <= 0) return;
    for (const ev of this.stroke.step(dt)) {
      if (ev.type === 'strike') this.strike(c);
    }
  }

  view(): SabreView {
    const s = this.stroke;
    return {
      phase: s.phase,
      progress: Math.round(s.progress * 1000) / 1000,
      cooldown: Math.round(s.cooldown * 1000) / 1000,
      swings: s.swings,
      hits: s.hits,
      lastHit: this.lastHit ? { ...this.lastHit } : null,
      lastBlocked: this.lastBlocked,
    };
  }

  /** A press made afoot is not the sabre's (the musket takes it). */
  private drop(): boolean {
    this.pending = false;
    this.prevHeld = false;
    return false;
  }

  private readPress(): boolean {
    let edge = this.pending;
    this.pending = false;
    const p = this.player;
    if (!p) return edge;
    const scripted = p.scriptedStep;
    if (scripted) {
      const held = scripted.hold.has('melee');
      if (held && !this.prevHeld) edge = true;
      this.prevHeld = held;
    } else {
      this.prevHeld = false;
      if (p.input?.consumePressed('melee')) edge = true;
    }
    return edge;
  }

  private tryStart(c: SabreContext): void {
    let reason: SabreBlock | null = null;
    if (c.locked) reason = 'locked';
    else if (c.down) reason = 'down';
    else if (!this.stroke.ready) reason = 'busy';
    if (reason) {
      this.lastBlocked = reason;
      return;
    }
    this.lastBlocked = null;
    this.stroke.start();
    // The cut draws across the body: a roll into the swing.
    this.player?.rig.kick(-0.8, 2.2);
    this.engine.bus.emit('weapon.melee', {
      phase: 'swing',
      cancelledReload: false,
      weapon: 'sabre',
    });
  }

  private strike(c: SabreContext): void {
    const bus = this.engine.bus;
    bus.emit('weapon.melee', { phase: 'strike', cancelledReload: false, weapon: 'sabre' });
    const hit = this.striker
      ? this.striker(c.x, c.y, c.z, c.heading, this.stroke.tuning, 'sabre')
      : null;
    if (!hit) {
      // Cut into the air: the weight carries the view on.
      this.player?.rig.kick(1.2, -1.5);
      return;
    }
    hit.weapon = 'sabre';
    this.stroke.hits++;
    this.lastHit = hit;
    this.player?.rig.kick(2.5, -3);
    bus.emit('weapon.meleeHit', hit);
  }
}
