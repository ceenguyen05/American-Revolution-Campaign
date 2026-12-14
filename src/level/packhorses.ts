/**
 * Loaded packhorses standing in a string (M6 Edge Hill): flour horses nose to tail, a lead rope
 * apart, one instanced draw for the whole string. One of them can be the "bolter": when its marker
 * is shown it breaks from the string and runs to the marker's place, stands loose there, and
 * when the marker is hidden again (the player caught it: an `interact` trigger) it is led back to
 * its slot. The data drives it only through `showMarker` and `hideMarker`; the bolting sound is
 * the data's own `playSound`.
 *
 * The simulation (`PackString`) is pure; `buildPackhorseMesh` makes the placeholder horse (a body,
 * neck, head, legs and a flour pack, merged, vertex colours). Art can swap the mesh later.
 */
import {
  BoxGeometry,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardNodeMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface PackhorseString {
  /** Where the head of the string stands, and the way it faces (radians, 0 = north, clockwise). */
  x: number;
  z: number;
  heading: number;
  /** Horses in the string (default 8). */
  count?: number;
  /** Nose to tail, m (default 2.7). */
  spacing?: number;
  /** One horse that bolts when `marker` is shown and is caught when it is hidden again. */
  bolter?: { marker: string; index: number };
}

export type PackState = 'string' | 'bolting' | 'loose' | 'returning';

export interface PackHorseSim {
  state: PackState;
  x: number;
  z: number;
  heading: number;
  /** Slot in the string. */
  sx: number;
  sz: number;
  speed: number;
  /** Walk phase for the leg-less bob, radians. */
  phase: number;
}

/** What a checkpoint keeps of the string: the bolter only (the rest never move). */
export interface PackSave {
  state: PackState;
  x: number;
  z: number;
  heading: number;
  phase: number;
}

export const BOLT_SPEED = 7;
export const RETURN_SPEED = 1.8;

export class PackString {
  readonly horses: PackHorseSim[] = [];
  bolterIndex = -1;
  /** Where the bolter runs to, set by the level from the marker's place. */
  runTo: { x: number; z: number } | null = null;
  private readonly marker: string | null;

  constructor(readonly def: PackhorseString) {
    const n = Math.max(1, Math.floor(def.count ?? 8));
    const gap = def.spacing ?? 2.7;
    // The string trails behind its head: slot k stands k gaps back along the heading.
    const fx = Math.sin(def.heading);
    const fz = -Math.cos(def.heading);
    for (let k = 0; k < n; k++) {
      const x = def.x - fx * gap * k;
      const z = def.z - fz * gap * k;
      this.horses.push({
        state: 'string',
        x,
        z,
        heading: def.heading,
        sx: x,
        sz: z,
        speed: 0,
        phase: k * 1.7,
      });
    }
    this.marker = def.bolter?.marker ?? null;
    if (def.bolter) this.bolterIndex = Math.min(n - 1, Math.max(0, def.bolter.index));
  }

  get bolter(): PackHorseSim | null {
    return this.bolterIndex >= 0 ? (this.horses[this.bolterIndex] ?? null) : null;
  }

  capture(): PackSave | null {
    const b = this.bolter;
    return b ? { state: b.state, x: b.x, z: b.z, heading: b.heading, phase: b.phase } : null;
  }

  restore(save: PackSave | null | undefined): void {
    const b = this.bolter;
    if (!b || !save) return;
    b.state = save.state;
    b.x = save.x;
    b.z = save.z;
    b.heading = save.heading;
    b.phase = save.phase;
    b.speed = 0;
  }

  /** The level tells the string a marker went on or off. Returns true when the string changed. */
  markerChanged(id: string, shown: boolean): boolean {
    const b = this.bolter;
    if (!b || id !== this.marker) return false;
    if (shown && (b.state === 'string' || b.state === 'returning') && this.runTo) {
      b.state = 'bolting';
      return true;
    }
    if (!shown && (b.state === 'bolting' || b.state === 'loose')) {
      b.state = 'returning';
      return true;
    }
    return false;
  }

  /** Moves the bolter; returns true while anything moved (the instances need a rewrite). */
  step(dt: number): boolean {
    const b = this.bolter;
    if (!b) return false;
    if (b.state === 'bolting' && this.runTo) {
      const done = this.walk(b, this.runTo.x, this.runTo.z, BOLT_SPEED, dt);
      if (done) b.state = 'loose';
      return true;
    }
    if (b.state === 'returning') {
      const done = this.walk(b, b.sx, b.sz, RETURN_SPEED, dt);
      if (done) {
        b.state = 'string';
        b.heading = this.def.heading;
      }
      return true;
    }
    if (b.state === 'loose') {
      b.phase += dt * 2;
      return true;
    }
    return false;
  }

  private walk(h: PackHorseSim, tx: number, tz: number, speed: number, dt: number): boolean {
    const dx = tx - h.x;
    const dz = tz - h.z;
    const d = Math.hypot(dx, dz);
    const step = speed * dt;
    h.speed = speed;
    h.phase += dt * speed * 1.6;
    if (d <= Math.max(0.05, step)) {
      h.x = tx;
      h.z = tz;
      h.speed = 0;
      return true;
    }
    h.x += (dx / d) * step;
    h.z += (dz / d) * step;
    h.heading = Math.atan2(dx, -dz);
    return false;
  }
}

/** One placeholder loaded horse about 2.1 m long and 1.5 m at the withers, origin on the ground. */
export function buildPackhorseGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const add = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    hex: number,
  ): void => {
    const g = new BoxGeometry(w, h, d);
    g.translate(x, y, z);
    const c = new Color(hex);
    const n = g.getAttribute('position').count;
    const colours = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      colours[i * 3] = c.r;
      colours[i * 3 + 1] = c.g;
      colours[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new Float32BufferAttribute(colours, 3));
    parts.push(g);
  };
  // The horse faces -z (north at heading 0).
  add(0.55, 0.62, 1.7, 0, 1.0, 0, 0x6b4a32);
  add(0.22, 0.6, 0.3, 0, 1.45, -0.95, 0x6b4a32);
  add(0.2, 0.22, 0.5, 0, 1.55, -1.25, 0x5c4029);
  for (const [lx, lz] of [
    [-0.18, -0.65],
    [0.18, -0.65],
    [-0.18, 0.65],
    [0.18, 0.65],
  ] as const)
    add(0.12, 0.7, 0.12, lx, 0.35, lz, 0x3b2a1c);
  // The flour pack: two sacks across the saddle.
  add(0.95, 0.5, 0.95, 0, 1.55, 0.05, 0xc9bda0);
  add(0.6, 0.12, 0.7, 0, 1.86, 0.05, 0xb3a684);
  return mergeGeometries(parts, false) ?? parts[0]!;
}

export interface PackhorseView {
  readonly mesh: InstancedMesh;
  /** Writes the string's current pose into the instances. */
  update(): void;
  dispose(): void;
}

const m4 = new Matrix4();
const q = new Quaternion();
const v = new Vector3();
const s1 = new Vector3(1, 1, 1);
const up = new Vector3(0, 1, 0);

export function buildPackhorseView(
  string: PackString,
  groundAt: (x: number, z: number) => number,
): PackhorseView {
  const geometry = buildPackhorseGeometry();
  const material = new MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 });
  material.vertexColors = true;
  const mesh = new InstancedMesh(geometry, material, string.horses.length);
  mesh.name = 'packhorses';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  const write = (): void => {
    for (let i = 0; i < string.horses.length; i++) {
      const h = string.horses[i]!;
      const bob =
        h.state === 'string'
          ? Math.sin(h.phase) * 0.012
          : Math.abs(Math.sin(h.phase)) * 0.06 * Math.min(1, h.speed);
      q.setFromAxisAngle(up, -h.heading);
      v.set(h.x, groundAt(h.x, h.z) + bob, h.z);
      m4.compose(v, q, s1);
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  write();
  return {
    mesh,
    update: write,
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}

/** Where a string's colliders go: a physics world's box add and remove. */
export interface BoxHost {
  add(spec: {
    x: number;
    y: number;
    z: number;
    hx: number;
    hy: number;
    hz: number;
    rotY: number;
  }): unknown;
  remove(handle: unknown): void;
}

/** Half extents of a standing loaded horse, m. */
export const HORSE_BOX = { hx: 0.38, hy: 0.9, hz: 0.95 } as const;

/**
 * A box for every horse standing in the string, so the player cannot walk through it. The bolter
 * has none while it is away (a static box cannot follow it) and gets one back at its slot when it
 * is standing in the string again. `sync()` is a constant-time check of that one horse.
 */
export class PackColliders {
  private readonly handles: Array<unknown | null>;

  constructor(
    private readonly string: PackString,
    private readonly groundAt: (x: number, z: number) => number,
    private readonly host: BoxHost,
  ) {
    this.handles = string.horses.map((_, i) => this.make(i));
  }

  private make(i: number): unknown {
    const h = this.string.horses[i]!;
    return this.host.add({
      x: h.x,
      y: this.groundAt(h.x, h.z) + HORSE_BOX.hy,
      z: h.z,
      hx: HORSE_BOX.hx,
      hy: HORSE_BOX.hy,
      hz: HORSE_BOX.hz,
      rotY: -h.heading,
    });
  }

  /** Number of boxes standing now. */
  get count(): number {
    let n = 0;
    for (const h of this.handles) if (h !== null) n++;
    return n;
  }

  sync(): void {
    const i = this.string.bolterIndex;
    if (i < 0) return;
    const standing = this.string.horses[i]!.state === 'string';
    const has = this.handles[i] !== null;
    if (standing && !has) this.handles[i] = this.make(i);
    else if (!standing && has) {
      this.host.remove(this.handles[i]);
      this.handles[i] = null;
    }
  }

  dispose(): void {
    this.handles.forEach((h, i) => {
      if (h !== null) this.host.remove(h);
      this.handles[i] = null;
    });
  }
}
