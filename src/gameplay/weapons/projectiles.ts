/**
 * Balls in flight (E-07). Each fixed step every ball is integrated (ballistics.ts) and the
 * chord it flew is ray-cast against the world, so a hit lands when the ball gets there
 * (0.3 s at 100 m), not when the trigger is pulled. The ray caster is injected (Rapier in
 * the game, a fake in unit tests), so this file has no physics import.
 */
import { MUSKET_TUNING, type MusketTuning } from './musket-tuning';
import { ballSpeed, damageScale, stepBall, type BallState, type Vec3Like } from './ballistics';

export interface RayHit {
  /** Distance along the ray, m. */
  distance: number;
  /** Rapier collider handle (or any id the caster uses). */
  handle: number;
}

/** Casts a ray from `origin` along unit `dir` up to `maxDistance`; null when clear. */
export type RayCaster = (origin: Vec3Like, dir: Vec3Like, maxDistance: number) => RayHit | null;

export interface BallImpact {
  ball: number;
  /** Who fired it ('player', an actor or group id). */
  owner: string;
  point: Vec3Like;
  handle: number;
  /** Straight-line distance from the muzzle, m. */
  range: number;
  speed: number;
  seconds: number;
  /** Row 29 damage multiplier at this range. */
  damage: number;
}

interface Ball extends BallState {
  id: number;
  owner: string;
  origin: Vec3Like;
}

/** A ball in flight as a checkpoint stores it (E-11b: NPC volleys restore mid-flight). */
export interface BallSave {
  id: number;
  owner: string;
  origin: [number, number, number];
  pos: [number, number, number];
  vel: [number, number, number];
  age: number;
  travelled: number;
}

export interface ProjectileStats {
  active: number;
  fired: number;
  impacts: number;
  expired: number;
}

/** Most balls in flight at once; the oldest is dropped beyond this. */
export const MAX_BALLS = 64;

export class ProjectileSystem {
  private readonly balls: Ball[] = [];
  private nextId = 1;
  private readonly prev: Vec3Like = { x: 0, y: 0, z: 0 };
  private readonly dir: Vec3Like = { x: 0, y: 0, z: 0 };
  readonly stats: ProjectileStats = { active: 0, fired: 0, impacts: 0, expired: 0 };
  /**
   * E-15: told of every stretch a ball flies in a step (from `from` along unit `dir` for
   * `length` m, shortened to the strike when `hit`), so a near miss can be felt.
   */
  onFlight:
    | ((
        owner: string,
        origin: Vec3Like,
        from: Vec3Like,
        dir: Vec3Like,
        length: number,
        hit: RayHit | null,
      ) => void)
    | null = null;

  constructor(
    private readonly cast: RayCaster,
    private readonly tuning: MusketTuning = MUSKET_TUNING,
    /** Most balls in flight at once (E-11b: NPC fire keeps more than the player's 64). */
    private readonly maxBalls: number = MAX_BALLS,
  ) {}

  get active(): number {
    return this.balls.length;
  }

  /** Launches a ball; returns its id. */
  fire(origin: Vec3Like, dir: Vec3Like, speed: number, owner = 'player'): number {
    if (this.balls.length >= this.maxBalls) this.balls.shift();
    const id = this.nextId++;
    this.balls.push({
      id,
      owner,
      origin: { ...origin },
      pos: { ...origin },
      vel: { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed },
      age: 0,
      travelled: 0,
    });
    this.stats.fired++;
    this.stats.active = this.balls.length;
    return id;
  }

  /** Positions of balls in flight (tracers in the debug view). */
  positions(): Vec3Like[] {
    return this.balls.map((b) => ({ ...b.pos }));
  }

  /** Advances every ball by dt; returns this step's impacts. */
  step(dt: number): BallImpact[] {
    const out: BallImpact[] = [];
    const t = this.tuning;
    for (let i = 0; i < this.balls.length;) {
      const b = this.balls[i] as Ball;
      const p = this.prev;
      p.x = b.pos.x;
      p.y = b.pos.y;
      p.z = b.pos.z;
      stepBall(b, dt, t);
      const dx = b.pos.x - p.x;
      const dy = b.pos.y - p.y;
      const dz = b.pos.z - p.z;
      const len = Math.hypot(dx, dy, dz);
      let hit: RayHit | null = null;
      if (len > 1e-6) {
        this.dir.x = dx / len;
        this.dir.y = dy / len;
        this.dir.z = dz / len;
        hit = this.cast(p, this.dir, len);
        this.onFlight?.(b.owner, b.origin, p, this.dir, hit ? hit.distance : len, hit);
      }
      if (hit) {
        const point = {
          x: p.x + this.dir.x * hit.distance,
          y: p.y + this.dir.y * hit.distance,
          z: p.z + this.dir.z * hit.distance,
        };
        const range = Math.hypot(point.x - b.origin.x, point.y - b.origin.y, point.z - b.origin.z);
        const f = len > 0 ? hit.distance / len : 0;
        out.push({
          ball: b.id,
          owner: b.owner,
          point,
          handle: hit.handle,
          range,
          speed: ballSpeed(b),
          seconds: b.age - dt * (1 - f),
          damage: damageScale(range, t),
        });
        this.balls.splice(i, 1);
        this.stats.impacts++;
        continue;
      }
      if (b.age >= t.maxFlightSeconds || b.travelled >= t.maxRange) {
        this.balls.splice(i, 1);
        this.stats.expired++;
        continue;
      }
      i++;
    }
    this.stats.active = this.balls.length;
    return out;
  }

  clear(): void {
    this.balls.length = 0;
    this.stats.active = 0;
  }

  /** Balls in flight and the next id, JSON-safe. */
  capture(): { next: number; balls: BallSave[] } {
    const v = (p: Vec3Like): [number, number, number] => [p.x, p.y, p.z];
    return {
      next: this.nextId,
      balls: this.balls.map((b) => ({
        id: b.id,
        owner: b.owner,
        origin: v(b.origin),
        pos: v(b.pos),
        vel: v(b.vel),
        age: b.age,
        travelled: b.travelled,
      })),
    };
  }

  /** Puts the balls back as captured (stats are not restored). */
  restore(save: { next: number; balls: readonly BallSave[] }): void {
    const v = (a: readonly number[]): Vec3Like => ({ x: a[0] ?? 0, y: a[1] ?? 0, z: a[2] ?? 0 });
    this.nextId = save.next;
    this.balls.length = 0;
    for (const b of save.balls)
      this.balls.push({
        id: b.id,
        owner: b.owner,
        origin: v(b.origin),
        pos: v(b.pos),
        vel: v(b.vel),
        age: b.age,
        travelled: b.travelled,
      });
    this.stats.active = this.balls.length;
  }
}
