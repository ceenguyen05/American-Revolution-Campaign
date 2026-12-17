/**
 * Balls striking the ground, walls and timber (E-15): a short spurt of dirt where a ball
 * lands, so a miss can be seen and a volley coming in kicks up the earth around the player.
 * `StrikeField` is pure (a fixed ring of particles, positions worked out from their age);
 * `StrikeView` draws every one of them in a single instanced sprite draw.
 */
import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  Sprite,
  SpriteNodeMaterial,
  type Scene,
} from 'three/webgpu';
import { color, float, instancedBufferAttribute, uv, vec2 } from 'three/tsl';
import type { Vec3Like } from './ballistics';

export interface StrikeTuning {
  /** Clods per strike and strikes kept at once (the oldest is taken over). */
  perStrike: number;
  maxStrikes: number;
  /** Seconds a spurt lasts. */
  life: number;
  /** Upward and outward throw, m/s, and how fast the air takes it off, 1/s. */
  rise: number;
  spread: number;
  drag: number;
  gravity: number;
  /** Size of a clod at the strike and at the end, m. */
  sizeStart: number;
  sizeEnd: number;
  alpha: number;
  /** Strikes farther than this from the camera are not drawn, m. */
  maxDistance: number;
}

export const STRIKE_TUNING: Readonly<StrikeTuning> = {
  perStrike: 6,
  maxStrikes: 24,
  life: 0.75,
  rise: 3.6,
  spread: 1.7,
  drag: 3.5,
  gravity: 4.5,
  sizeStart: 0.11,
  sizeEnd: 0.45,
  alpha: 0.85,
  maxDistance: 140,
};

/** Cheap stable 0..1 from two integers. */
function hash(a: number, b: number): number {
  let t = (Math.imul(a + 1, 0x9e3779b9) + Math.imul(b + 1, 0x85ebca6b)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export class StrikeField {
  readonly tuning: StrikeTuning;
  /** Strikes so far (debug). */
  spawned = 0;
  private readonly origin: Float32Array;
  private readonly velocity: Float32Array;
  private readonly age: Float32Array;
  private next = 0;

  constructor(tuning: Partial<StrikeTuning> = {}) {
    this.tuning = { ...STRIKE_TUNING, ...tuning };
    const n = this.tuning.maxStrikes * this.tuning.perStrike;
    this.origin = new Float32Array(n * 3);
    this.velocity = new Float32Array(n * 3);
    this.age = new Float32Array(n).fill(Number.POSITIVE_INFINITY);
  }

  get capacity(): number {
    return this.age.length;
  }

  spawn(at: Vec3Like): void {
    const t = this.tuning;
    for (let k = 0; k < t.perStrike; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.capacity;
      const ang = hash(this.spawned, k * 3) * Math.PI * 2;
      const out = t.spread * hash(this.spawned, k * 3 + 1);
      this.origin[i * 3] = at.x;
      this.origin[i * 3 + 1] = at.y;
      this.origin[i * 3 + 2] = at.z;
      this.velocity[i * 3] = Math.cos(ang) * out;
      this.velocity[i * 3 + 1] = t.rise * (0.35 + 0.65 * hash(this.spawned, k * 3 + 2));
      this.velocity[i * 3 + 2] = Math.sin(ang) * out;
      this.age[i] = 0;
    }
    this.spawned++;
  }

  step(dt: number): void {
    for (let i = 0; i < this.age.length; i++) this.age[i] = this.age[i]! + dt;
  }

  /**
   * Fills positions, sizes and opacities of the live clods seen from `eye`; returns how many.
   */
  write(
    offsets: Float32Array,
    sizes: Float32Array,
    alphas: Float32Array,
    eye: Vec3Like | null = null,
  ): number {
    const t = this.tuning;
    const far2 = t.maxDistance * t.maxDistance;
    let n = 0;
    for (let i = 0; i < this.age.length; i++) {
      const age = this.age[i]!;
      if (age >= t.life) continue;
      const ox = this.origin[i * 3]!;
      const oy = this.origin[i * 3 + 1]!;
      const oz = this.origin[i * 3 + 2]!;
      if (eye) {
        const dx = ox - eye.x;
        const dy = oy - eye.y;
        const dz = oz - eye.z;
        if (dx * dx + dy * dy + dz * dz > far2) continue;
      }
      const travel = (1 - Math.exp(-t.drag * age)) / t.drag;
      const f = age / t.life;
      const size = t.sizeStart + (t.sizeEnd - t.sizeStart) * Math.sqrt(f);
      offsets[n * 3] = ox + this.velocity[i * 3]! * travel;
      offsets[n * 3 + 1] = Math.max(
        oy + size * 0.3,
        oy + this.velocity[i * 3 + 1]! * travel - 0.5 * t.gravity * age * age,
      );
      offsets[n * 3 + 2] = oz + this.velocity[i * 3 + 2]! * travel;
      sizes[n] = size;
      alphas[n] = t.alpha * (1 - f) * (1 - f * f * 0.3);
      n++;
    }
    return n;
  }

  clear(): void {
    this.age.fill(Number.POSITIVE_INFINITY);
  }
}

/** One instanced sprite draw for every clod in the field. */
export class StrikeView {
  readonly sprite: Sprite;
  private readonly offsets: InstancedBufferAttribute;
  private readonly sizes: InstancedBufferAttribute;
  private readonly alphas: InstancedBufferAttribute;
  /** A frame has drawn the sprite (its shader is built): from then on it is hidden while idle. */
  private drawn = false;
  /** Clods in the buffers as last uploaded. */
  private shown = 0;

  constructor(
    scene: Scene,
    readonly field: StrikeField,
    private readonly camera: { position: Vec3Like } | null = null,
  ) {
    const mk = (size: number): InstancedBufferAttribute => {
      const a = new InstancedBufferAttribute(new Float32Array(field.capacity * size), size);
      a.setUsage(DynamicDrawUsage);
      return a;
    };
    this.offsets = mk(3);
    this.sizes = mk(1);
    this.alphas = mk(1);
    const mat = new SpriteNodeMaterial({ transparent: true, depthWrite: false });
    mat.positionNode = instancedBufferAttribute(this.offsets);
    const size = instancedBufferAttribute<'float'>(this.sizes);
    mat.scaleNode = vec2(size, size);
    const p = uv().sub(0.5).mul(2);
    const soft = float(1).sub(p.length()).clamp(0, 1).mul(1.6).min(1);
    // Linear values: dark earth, so it does not glow at dawn or by night (the sprite is unlit).
    mat.colorNode = color(0.1, 0.072, 0.045);
    mat.opacityNode = soft.mul(instancedBufferAttribute<'float'>(this.alphas));
    mat.alphaTestNode = float(0.02);
    this.sprite = new Sprite(mat);
    // One clod of no size is drawn at first, so the shader compiles with the scene and the
    // first strike of a mission costs no hitch.
    this.sprite.count = 1;
    this.sprite.onAfterRender = () => {
      this.drawn = true;
    };
    this.sprite.frustumCulled = false;
    this.sprite.renderOrder = 9;
    this.sprite.name = 'ball-strikes';
    scene.add(this.sprite);
  }

  update(simDt: number): number {
    this.field.step(simDt);
    const s = this.sizes.array as Float32Array;
    const n = this.field.write(
      this.offsets.array as Float32Array,
      s,
      this.alphas.array as Float32Array,
      this.camera?.position ?? null,
    );
    // Idle: no draw, and nothing to upload unless the last clods are still in the buffers.
    this.sprite.visible = n > 0 || !this.drawn;
    if (n === 0 && this.shown === 0) return 0;
    if (n === 0) s[0] = 0;
    this.shown = n;
    this.sprite.count = Math.max(1, n);
    if (!this.sprite.visible) return n;
    this.offsets.needsUpdate = true;
    this.sizes.needsUpdate = true;
    this.alphas.needsUpdate = true;
    return n;
  }

  dispose(): void {
    this.sprite.removeFromParent();
  }
}
