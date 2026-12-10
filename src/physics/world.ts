/**
 * PhysicsWorld: the one Rapier world, stepped only from the engine's fixed sim step
 * (ADR 0005 §6). Pause and the choice freeze slow the step rate through the accumulator,
 * never the timestep, so they cannot change results; `?test=1` steps manually, so runs
 * are deterministic. Each step runs pre-physics hooks (player intent -> character
 * controller), `world.step()`, then post-physics hooks (sync, zones).
 */
import type { Collider, ColliderDesc, RigidBody, World } from '@dimforge/rapier3d-simd-compat';
import type { Engine } from '../core/engine';
import { FIXED_DT } from '../core/loop';
import { CollisionGroups } from './groups';
import type { Rapier } from './rapier';

export type PhysicsHook = (dt: number) => void;

export interface PhysicsWorldOptions {
  /** m/s² downwards. Rapier's own gravity only moves dynamic bodies; characters use their own. */
  gravity?: number;
}

export interface BoxSpec {
  /** Centre of the box. */
  x: number;
  y: number;
  z: number;
  /** Half extents in metres. */
  hx: number;
  hy: number;
  hz: number;
  /** Rotation about +y, radians. */
  rotY?: number;
  /** Rotation about +x, radians (ramps). Applied after rotY. */
  rotX?: number;
  groups?: number;
  friction?: number;
}

export interface PhysicsStats {
  steps: number;
  /** Mean milliseconds per step (hooks + solver) over the last 60 steps. */
  stepMs: number;
  /** Worst step in the last 60, ms. */
  maxStepMs: number;
  bodies: number;
  colliders: number;
}

interface Named {
  name: string;
  run: PhysicsHook;
}

const WINDOW = 60;

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class PhysicsWorld {
  readonly world: World;
  private readonly pre: Named[] = [];
  private readonly post: Named[] = [];
  private readonly samples = new Float64Array(WINDOW);
  private sampleCount = 0;
  private queriesStale = true;
  private totalSteps = 0;
  private fixedBody: RigidBody | null = null;

  constructor(
    readonly rapier: Rapier,
    options: PhysicsWorldOptions = {},
  ) {
    this.world = new rapier.World({ x: 0, y: -(options.gravity ?? 9.81), z: 0 });
    this.world.timestep = FIXED_DT;
  }

  get steps(): number {
    return this.totalSteps;
  }

  /** Runs before `world.step()` each fixed step, in the order added. Returns a remover. */
  addPrePhysics(name: string, run: PhysicsHook): () => void {
    return addNamed(this.pre, name, run);
  }

  /** Runs after `world.step()` each fixed step, in the order added. Returns a remover. */
  addPostPhysics(name: string, run: PhysicsHook): () => void {
    return addNamed(this.post, name, run);
  }

  /** One fixed step. The engine calls this through `attach`; tests call it directly. */
  step(): void {
    const t0 = now();
    this.refreshQueries();
    const dt = this.world.timestep;
    for (const h of this.pre) h.run(dt);
    this.world.step();
    for (const h of this.post) h.run(dt);
    this.totalSteps++;
    this.samples[this.sampleCount++ % WINDOW] = now() - t0;
  }

  /**
   * Makes scene queries see colliders added since the last step (Rapier rebuilds its
   * query tree inside `step()`). A zero-length step moves nothing.
   */
  refreshQueries(): void {
    if (!this.queriesStale) return;
    this.queriesStale = false;
    const dt = this.world.timestep;
    this.world.timestep = 0;
    this.world.step();
    this.world.timestep = dt;
  }

  /** Adds a collider (to a shared fixed body unless `body` is given). */
  addCollider(desc: ColliderDesc, body?: RigidBody): Collider {
    this.queriesStale = true;
    return this.world.createCollider(desc, body ?? this.staticBody());
  }

  /** A static box (walls, crates, test obstacles). Defaults to the STATIC group. */
  addBox(spec: BoxSpec): Collider {
    const r = this.rapier;
    const q = quatYX(spec.rotY ?? 0, spec.rotX ?? 0);
    const desc = r.ColliderDesc.cuboid(spec.hx, spec.hy, spec.hz)
      .setTranslation(spec.x, spec.y, spec.z)
      .setRotation(q)
      .setCollisionGroups(spec.groups ?? CollisionGroups.static)
      .setFriction(spec.friction ?? 0.8);
    return this.addCollider(desc);
  }

  /** A static upright capsule (figures, posts). Centre at x, y, z. */
  addCapsule(x: number, y: number, z: number, halfHeight: number, radius: number): Collider {
    const desc = this.rapier.ColliderDesc.capsule(halfHeight, radius)
      .setTranslation(x, y, z)
      .setCollisionGroups(CollisionGroups.static);
    return this.addCollider(desc);
  }

  removeCollider(collider: Collider): void {
    this.world.removeCollider(collider, false);
    this.queriesStale = true;
  }

  /** Exact world bytes (tests and the debug dump; checkpoints use per-system JSON). */
  snapshot(): Uint8Array {
    return this.world.takeSnapshot();
  }

  stats(): PhysicsStats {
    const n = Math.min(this.sampleCount, WINDOW);
    let sum = 0;
    let max = 0;
    for (let i = 0; i < n; i++) {
      const v = this.samples[i]!;
      sum += v;
      if (v > max) max = v;
    }
    return {
      steps: this.totalSteps,
      stepMs: n ? Math.round((sum / n) * 1000) / 1000 : 0,
      maxStepMs: Math.round(max * 1000) / 1000,
      bodies: this.world.bodies.len(),
      colliders: this.world.colliders.len(),
    };
  }

  /**
   * Joins the engine: one step system ('physics'), a `physics` state section and the
   * Physics debug panel. Returns the detach function.
   */
  attach(engine: Engine): () => void {
    const disposers = [
      engine.addStepSystem('physics', () => this.step()),
      engine.addStateSection('physics', () => this.stats()),
      engine.debug.register('Physics', (ui) => {
        ui.number('steps', () => this.totalSteps);
        ui.number('step ms (avg)', () => this.stats().stepMs);
        ui.number('step ms (max)', () => this.stats().maxStepMs);
        ui.number('bodies', () => this.world.bodies.len());
        ui.number('colliders', () => this.world.colliders.len());
        ui.text('timestep', () => `${(this.world.timestep * 1000).toFixed(2)} ms`);
        ui.text('hooks', () =>
          [...this.pre.map((h) => h.name), 'step', ...this.post.map((h) => h.name)].join(' > '),
        );
      }),
    ];
    return () => {
      for (const d of disposers) d();
    };
  }

  dispose(): void {
    this.world.free();
  }

  private staticBody(): RigidBody {
    this.fixedBody ??= this.world.createRigidBody(this.rapier.RigidBodyDesc.fixed());
    return this.fixedBody;
  }
}

/** Quaternion for a rotation about y, then about the (rotated) x axis. */
export function quatYX(yaw: number, pitch: number): { x: number; y: number; z: number; w: number } {
  const cy = Math.cos(yaw / 2);
  const sy = Math.sin(yaw / 2);
  const cx = Math.cos(pitch / 2);
  const sx = Math.sin(pitch / 2);
  // q = qy * qx
  return { x: cy * sx, y: sy * cx, z: -sy * sx, w: cy * cx };
}

function addNamed(list: Named[], name: string, run: PhysicsHook): () => void {
  const entry = { name, run };
  list.push(entry);
  return () => {
    const i = list.indexOf(entry);
    if (i >= 0) list.splice(i, 1);
  };
}
