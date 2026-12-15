/**
 * Placeholder NPC bodies (E-11a) until ART-06 brings outfits and character pools: one
 * instanced capsule draw for every NPC (coloured by side, a lighter cap for the head end so
 * the facing reads), one instanced box draw for the horses of mounted NPCs, and a small
 * instanced lantern glow for lantern carriers. The dead and the wounded who are down fall
 * over in FALL_SECONDS and lie still (no wound is drawn); a kneeling man is drawn lower.
 * E-19: a man swinging the butt leans back through the wind-up and pitches forward at the
 * blow; a man reeling from one leans back and straightens (placeholder for art's clips).
 * E-17: `update` gets the engine's gore flag as `blood`, kept in `blood`; the first wound or
 * blood visual added here must draw only while it is true.
 *
 * Debug overlay (the NPC panel's toggle or `npc debug true`): one vertex-coloured line draw
 * with each watching NPC's vision cone at its current sight range against the player, a
 * detection meter bar over its head (green to red, white while challenging) and the routes
 * of route walkers, for NPCs within DEBUG_RADIUS of the player.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  LineBasicNodeMaterial,
  LineSegments,
  Matrix4,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type Scene,
} from 'three/webgpu';
import { SENTRY_MODES, SIDE_COLOR, hostile } from './npc-tuning';
import { angleDiff } from './perception';
import type { NpcViewLike } from './npc-system';
import type { NpcAgent, NpcWorld } from './npc-world';
import { BUTT_TUNING } from '../weapons/butt-stroke';
import { gunLean, isGunAction } from '../gun/gun-tuning';
import type { NpcHorsePool } from './npc-horse-view';
import { paintLegs } from './placeholder-legs';

const BODY_RADIUS = 0.25;
const BODY_LENGTH = 1.2;
const BODY_HALF = BODY_RADIUS + BODY_LENGTH / 2;

/**
 * E-19: body lean for a butt stroke or a reel, radians (+ forward), from the drill and its
 * time left. 0 for every other drill.
 */
export function meleeLean(drill: string, drillT: number): number {
  if (drill === 'stagger') return -0.3 * Math.max(0, Math.min(1, drillT / BUTT_TUNING.stagger));
  if (drill !== 'butt') return 0;
  const w = BUTT_TUNING.npcWindup;
  const r = BUTT_TUNING.recover;
  const e = w + r - drillT;
  if (e < w * 0.7) return -0.2 * Math.max(0, e / (w * 0.7));
  if (e < w) return -0.2 + 0.55 * ((e - w * 0.7) / (w * 0.3));
  return 0.35 * Math.max(0, 1 - (e - w) / r);
}
/** Rider's seat over the ground on a horse, m. */
const SEAT = 1.1;
/** Debug overlay radius around the player, m. */
const DEBUG_RADIUS = 80;
const CONE_ARC = 8;

/**
 * E-11c: dressed pool members drawn by the animation system. A man the crowd has dressed is
 * skipped here (no capsule); his horse and lantern, if any, are still drawn by this view.
 */
export interface CrowdHook {
  has(id: string): boolean;
  /** Runs once per frame before the capsules are written (creates, removes and drives men). */
  sync(world: NpcWorld, alpha: number, focus: { x: number; z: number; heading?: number }): void;
  dispose(): void;
}

export interface NpcViewOptions {
  /** Bodies cast shadows (off on Low). */
  shadows?: boolean;
  /** Starting capacity; grows by doubling. */
  capacity?: number;
}

export class NpcView implements NpcViewLike {
  private bodies!: InstancedMesh;
  private horses!: InstancedMesh;
  private lamps!: InstancedMesh;
  private capacity = 0;
  private readonly bodyGeo: CapsuleGeometry;
  private readonly horseGeo: BoxGeometry;
  private readonly lampGeo: SphereGeometry;
  private readonly bodyMat = new MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 });
  private readonly horseMat = new MeshStandardNodeMaterial({ color: 0x3d2a1c, roughness: 0.9 });
  private readonly lampMat = new MeshBasicNodeMaterial({ color: 0xffc46b });
  private readonly lines: LineSegments;
  private readonly lineGeo = new BufferGeometry();
  private linePos = new Float32Array(0);
  private lineCol = new Float32Array(0);
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly v = new Vector3();
  private readonly s = new Vector3(1, 1, 1);
  private readonly up = new Vector3(0, 1, 0);
  private readonly side = new Vector3(1, 0, 0);
  private readonly color = new Color();
  private readonly qFlat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
  /** E-27: a fallen horse rolls onto its side (about its long axis). */
  private readonly qRoll = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
  private readonly qTmp = new Quaternion();
  private readonly qId = new Quaternion();
  private readonly qFall = new Quaternion();
  private readonly qLean = new Quaternion();
  private readonly xAxis = new Vector3(1, 0, 0);
  private readonly shadows: boolean;

  constructor(
    private readonly scene: Scene,
    options: NpcViewOptions = {},
  ) {
    this.shadows = options.shadows ?? false;
    this.bodyGeo = new CapsuleGeometry(BODY_RADIUS, BODY_LENGTH, 3, 8);
    // Lighter top quarter so a body's head end reads at night.
    const pos = this.bodyGeo.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const top = pos.getY(i) > BODY_HALF - 0.32 ? 1.35 : 1;
      col[i * 3] = top;
      col[i * 3 + 1] = top;
      col[i * 3 + 2] = top;
    }
    this.bodyGeo.setAttribute('color', new BufferAttribute(col, 3));
    this.bodyMat.vertexColors = true;
    // Stockings and shoes on the lower legs (materials only; one draw as before).
    paintLegs(this.bodyMat, -BODY_HALF);
    this.horseGeo = new BoxGeometry(0.55, 1.0, 2.0);
    this.horseGeo.translate(0, 1.0, 0);
    this.lampGeo = new SphereGeometry(0.09, 6, 4);
    this.grow(options.capacity ?? 64);
    this.lines = new LineSegments(
      this.lineGeo,
      new LineBasicNodeMaterial({ vertexColors: true, depthTest: false, transparent: true }),
    );
    this.linePos = new Float32Array(600);
    this.lineCol = new Float32Array(600);
    this.lineGeo.setAttribute(
      'position',
      new BufferAttribute(this.linePos, 3).setUsage(DynamicDrawUsage),
    );
    this.lineGeo.setAttribute(
      'color',
      new BufferAttribute(this.lineCol, 3).setUsage(DynamicDrawUsage),
    );
    this.lineGeo.setDrawRange(0, 0);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 999;
    this.lines.visible = false;
    this.scene.add(this.lines);
  }

  /** E-17: the engine's gore flag as of the last `update` (no wound visual reads it yet). */
  blood = true;

  private crowd: CrowdHook | null = null;
  private disposed = false;
  /** E-28: the art horse for riderless horses; loaded on the first one (lazy chunk). */
  private horsePool: NpcHorsePool | null = null;
  private horsePoolAsked = false;

  /** E-11c: hands bodies to a crowd of dressed members (null takes them back). */
  setCrowd(crowd: CrowdHook | null): void {
    if (this.disposed) {
      crowd?.dispose();
      return;
    }
    if (this.crowd && this.crowd !== crowd) this.crowd.dispose();
    this.crowd = crowd;
  }

  /** The current crowd (panel, tests). */
  get dressed(): CrowdHook | null {
    return this.crowd;
  }

  update(
    world: NpcWorld,
    alpha: number,
    focus: { x: number; z: number; heading?: number },
    debug: boolean,
    blood = true,
  ): void {
    this.blood = blood;
    const crowd = this.crowd;
    crowd?.sync(world, alpha, focus);
    const agents = world.agents;
    if (agents.length > this.capacity) this.grow(Math.max(agents.length, this.capacity * 2));
    let nb = 0;
    let nh = 0;
    let nl = 0;
    const pool = this.horsePool;
    pool?.begin(performance.now() / 1000);
    for (const a of agents) {
      const st = a.st;
      const x = a.px + (st.x - a.px) * alpha;
      const y = a.py + (st.y - a.py) * alpha;
      const z = a.pz + (st.z - a.pz) * alpha;
      const h = a.pheading + angleDiff(st.heading, a.pheading) * alpha;
      // three.js: rotation.y = -heading (0 = north = -z).
      this.q.setFromAxisAngle(this.up, -h);
      const fallen = st.dead || st.down;
      const seat = a.mounted && !fallen ? SEAT : 0;
      if (fallen) {
        // Falls over (st.fall 0..1) and lies still.
        const f = Math.min(1, Math.max(0, st.fall));
        this.qFall.slerpQuaternions(this.qId, this.qFlat, f * f);
        this.qTmp.copy(this.q).multiply(this.qFall);
        this.v.set(x, y + BODY_HALF + (BODY_RADIUS - BODY_HALF) * f, z);
        this.s.set(1, 1, 1);
        this.m.compose(this.v, this.qTmp, this.s);
      } else if (st.yielded && !a.mounted && world.handsUp(a)) {
        // E-21a: hands raised, shown as a small lean back (forward = toward -z).
        this.qLean.setFromAxisAngle(this.xAxis, 0.12);
        this.qTmp.copy(this.q).multiply(this.qLean);
        this.v.set(0, BODY_HALF, 0).applyQuaternion(this.qTmp);
        this.v.x += x;
        this.v.y += y;
        this.v.z += z;
        this.m.compose(this.v, this.qTmp, this.s);
      } else if (st.crouch && !a.mounted) {
        this.s.set(1, 0.66, 1);
        this.v.set(x, y + BODY_HALF * 0.66, z);
        this.m.compose(this.v, this.q, this.s);
        this.s.set(1, 1, 1);
      } else if (
        (st.drill === 'butt' || st.drill === 'stagger' || isGunAction(st.drill)) &&
        !a.mounted
      ) {
        // E-19: lean about the feet (forward = toward -z, a negative turn about x).
        const lean = isGunAction(st.drill)
          ? gunLean(st.drill, st.drillT)
          : meleeLean(st.drill, st.drillT);
        this.qLean.setFromAxisAngle(this.xAxis, -lean);
        this.qTmp.copy(this.q).multiply(this.qLean);
        this.v.set(0, BODY_HALF, 0).applyQuaternion(this.qTmp);
        this.v.x += x;
        this.v.y += y;
        this.v.z += z;
        this.m.compose(this.v, this.qTmp, this.s);
      } else {
        this.v.set(x, y + seat + BODY_HALF, z);
        this.m.compose(this.v, this.q, this.s);
      }
      if (!crowd?.has(a.id)) {
        this.bodies.setMatrixAt(nb, this.m);
        this.bodies.setColorAt(nb, this.color.setHex(SIDE_COLOR[a.side]));
        nb++;
      }
      if (a.mounted) {
        this.v.set(x, y, z);
        this.m.compose(this.v, this.q, this.s);
        this.horses.setMatrixAt(nh++, this.m);
      } else if (st.horse !== undefined) {
        // E-27: the horse a rider lost: gallops off, stands or lies (rolls onto its side).
        const hx = a.hpx + ((st.hx ?? x) - a.hpx) * alpha;
        const hz = a.hpz + ((st.hz ?? z) - a.hpz) * alpha;
        const f = Math.min(1, Math.max(0, st.hfall ?? 0));
        this.v.set(hx, (st.hy ?? y) + 0.28 * f * f, hz);
        this.qLean.setFromAxisAngle(this.up, -(st.hheading ?? h));
        if (!this.horsePoolAsked) this.askHorsePool();
        const hh = st.hheading ?? h;
        // E-28: the art horse draws it when it is loaded and there is room; else the box.
        if (!pool?.draw(a, hx, st.hy ?? y, hz, hh, f, Math.hypot(hx - focus.x, hz - focus.z))) {
          this.qFall.slerpQuaternions(this.qId, this.qRoll, f * f);
          this.qTmp.copy(this.qLean).multiply(this.qFall);
          this.m.compose(this.v, this.qTmp, this.s);
          this.horses.setMatrixAt(nh++, this.m);
        }
      }
      if (a.lantern && !st.dead && !st.down) {
        // Held at the right hand, a little forward.
        this.v
          .set(0.3, seat + 0.8, -0.25)
          .applyQuaternion(this.q)
          .add(this.side.set(x, y, z));
        this.m.compose(this.v, this.q, this.s);
        this.lamps.setMatrixAt(nl++, this.m);
      }
    }
    pool?.end();
    this.finish(this.bodies, nb, true);
    this.finish(this.horses, nh, false);
    this.finish(this.lamps, nl, false);
    this.lines.visible = debug;
    if (debug) this.drawDebug(world, focus);
  }

  /** Loads the riderless-horse pool once (a separate chunk; boxes show until it is in). */
  private askHorsePool(): void {
    this.horsePoolAsked = true;
    void import('./npc-horse-view').then((m) => {
      if (this.disposed) return;
      this.horsePool = new m.NpcHorsePool(
        this.scene,
        this.shadows ? m.MAX_ART_HORSES : m.LOW_ART_HORSES,
      );
    });
  }

  /** Riderless horses drawn as the art horse right now (debug, tests). */
  get artHorses(): number {
    return this.horsePool?.count ?? 0;
  }

  dispose(): void {
    this.disposed = true;
    this.horsePool?.dispose();
    this.horsePool = null;
    this.crowd?.dispose();
    this.crowd = null;
    for (const mesh of [this.bodies, this.horses, this.lamps]) {
      this.scene.remove(mesh);
      mesh.dispose();
    }
    this.scene.remove(this.lines);
    this.bodyGeo.dispose();
    this.horseGeo.dispose();
    this.lampGeo.dispose();
    this.lineGeo.dispose();
    this.bodyMat.dispose();
    this.horseMat.dispose();
    this.lampMat.dispose();
    (this.lines.material as LineBasicNodeMaterial).dispose();
  }

  private finish(mesh: InstancedMesh, count: number, colors: boolean): void {
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (colors && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  private grow(capacity: number): void {
    const old = [this.bodies, this.horses, this.lamps];
    for (const mesh of old) {
      if (!mesh) continue;
      this.scene.remove(mesh);
      mesh.dispose();
    }
    this.capacity = capacity;
    this.bodies = this.mesh(this.bodyGeo, this.bodyMat, capacity, this.shadows);
    this.bodies.setColorAt(0, this.color.setHex(0xffffff));
    this.bodies.instanceColor?.setUsage(DynamicDrawUsage);
    this.horses = this.mesh(this.horseGeo, this.horseMat, capacity, this.shadows);
    this.lamps = this.mesh(this.lampGeo, this.lampMat, capacity, false);
  }

  private mesh(
    geo: BufferGeometry,
    mat: MeshStandardNodeMaterial | MeshBasicNodeMaterial,
    capacity: number,
    shadows: boolean,
  ): InstancedMesh {
    const mesh = new InstancedMesh(geo, mat, capacity);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = shadows;
    mesh.receiveShadow = false;
    mesh.count = 0;
    mesh.visible = false;
    this.scene.add(mesh);
    return mesh;
  }

  private drawDebug(world: NpcWorld, focus: { x: number; z: number }): void {
    const near: NpcAgent[] = [];
    const routes = new Set<string>();
    let segs = 0;
    for (const a of world.agents) {
      if (Math.hypot(a.st.x - focus.x, a.st.z - focus.z) > DEBUG_RADIUS) continue;
      near.push(a);
      const watching =
        SENTRY_MODES.has(a.mode) && hostile(a.fights, world.playerSide) && !a.st.dead;
      if (watching) segs += CONE_ARC + 2 + 1;
      if (a.route && a.leader === null && !routes.has(a.route.id)) {
        routes.add(a.route.id);
        segs += a.route.xs.length - 1;
      }
    }
    if (this.linePos.length < segs * 6) {
      const n = Math.max(segs * 6, this.linePos.length * 2, 600);
      this.linePos = new Float32Array(n);
      this.lineCol = new Float32Array(n);
      this.lineGeo.setAttribute(
        'position',
        new BufferAttribute(this.linePos, 3).setUsage(DynamicDrawUsage),
      );
      this.lineGeo.setAttribute(
        'color',
        new BufferAttribute(this.lineCol, 3).setUsage(DynamicDrawUsage),
      );
    }
    let k = 0;
    const seg = (
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      r: number,
      g: number,
      b: number,
    ): void => {
      const p = this.linePos;
      const c = this.lineCol;
      p[k] = ax;
      p[k + 1] = ay;
      p[k + 2] = az;
      p[k + 3] = bx;
      p[k + 4] = by;
      p[k + 5] = bz;
      c[k] = c[k + 3] = r;
      c[k + 1] = c[k + 4] = g;
      c[k + 2] = c[k + 5] = b;
      k += 6;
    };
    const drawn = new Set<string>();
    for (const a of near) {
      const st = a.st;
      if (a.route && a.leader === null && !drawn.has(a.route.id)) {
        drawn.add(a.route.id);
        const r = a.route;
        for (let i = 0; i < r.xs.length - 1; i++)
          seg(
            r.xs[i]!,
            st.y + 0.15,
            r.zs[i]!,
            r.xs[i + 1]!,
            st.y + 0.15,
            r.zs[i + 1]!,
            0.3,
            0.6,
            1,
          );
      }
      if (!(SENTRY_MODES.has(a.mode) && hostile(a.fights, world.playerSide)) || st.dead) continue;
      const range = a.range > 0 ? a.range : a.sight;
      const y = st.y + 1.0;
      const cr = st.alert === 'challenge' ? 1 : st.alert === 'suspicious' ? 1 : 0.9;
      const cg = st.alert === 'challenge' ? 0.2 : st.alert === 'suspicious' ? 0.75 : 0.9;
      const cb = st.alert === 'calm' ? 0.3 : 0.2;
      let lx = st.x + Math.sin(st.heading - a.fov) * range;
      let lz = st.z - Math.cos(st.heading - a.fov) * range;
      seg(st.x, y, st.z, lx, y, lz, cr, cg, cb);
      for (let i = 1; i <= CONE_ARC; i++) {
        const t = st.heading - a.fov + (2 * a.fov * i) / CONE_ARC;
        const nx = st.x + Math.sin(t) * range;
        const nz = st.z - Math.cos(t) * range;
        seg(lx, y, lz, nx, y, nz, cr, cg, cb);
        lx = nx;
        lz = nz;
      }
      seg(st.x, y, st.z, lx, y, lz, cr, cg, cb);
      // Meter bar: green at 0 to red at 1, white while challenging.
      const top = st.y + (a.mounted ? SEAT : 0) + 2.1;
      const m = st.meter;
      if (st.alert === 'challenge') seg(st.x, top, st.z, st.x, top + 1, st.z, 1, 1, 1);
      else seg(st.x, top, st.z, st.x, top + Math.max(0.03, m), st.z, m, 1 - m, 0.1);
    }
    this.lineGeo.setDrawRange(0, k / 3);
    (this.lineGeo.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (this.lineGeo.getAttribute('color') as BufferAttribute).needsUpdate = true;
  }
}
