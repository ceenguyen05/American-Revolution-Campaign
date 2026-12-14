/**
 * Moving NPC boats (E-34): other boats on routes with crews, the ferry traffic beside the
 * player's boat in M14 and M15, the British boats off the quay in M24. Visual only: no physics,
 * no watchers, no collider (the player's boat and the NPC boats pass through each other, so a
 * route should keep clear of the player's corridor). Lazy chunk, loaded by the level only when
 * its layout lists `npcBoats`.
 *
 * Data: `NpcBoatDef` (layout field `npcBoats`). A boat waits on its oars at the route's start;
 * it sets off `delay` seconds after the level is up, or when the mission flag `goFlag` is set
 * (`setFlag` in the script), and is taken away when `removeFlag` is set or, with `atEnd:
 * 'remove'`, when it reaches the end. So a mission script drives a boat with flags it already has.
 *
 * Cost per boat on Low: the procedural hull (1 draw), the oars (1 instanced draw) and the crew
 * (1 instanced draw of small seated figures); other presets dress the Durham boat with the kit
 * hull (3 more draws, 12 with its benches). Boats past `FAR_HIDE` metres are not drawn. Debug
 * panel: "NPC boats". Commands: `npcboat.state`, `npcboat.go <id>`, `npcboat.remove <id>`.
 */
import {
  BoxGeometry,
  BufferGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardNodeMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type Object3D,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { TierId } from '../../core/assets/pack-format';
import type { Engine } from '../../core/engine';
import { log } from '../../core/log';
import type { PresetId } from '../../core/presets';
import type { RenderSystem } from '../../render/render-system';
import {
  crewMotion,
  crewSeats,
  passengerSeats,
  sinkAt,
  type CrewMotion,
  type Seat,
} from './aboard';
import { loadBoatKitFactory } from './boat-kit';
import { fitRouteToShore } from './boat-shore';
import { boatProfile, type BoatGear, type BoatProfile } from './boat-profiles';
import type { BoatPose } from './boat-sim';
import { BoatVisual, lerpPose, paint } from './boat-view';
import { CorridorSpline, newSample, type SplineSample } from './spline';

export type NpcBoatSide = 'british' | 'continental' | 'civilian';

export interface NpcBoatDef {
  id: string;
  /** Boat profile id (`skiff-m10`, `troop-boat-m14`, `durham-m15`). */
  profile: string;
  /** The route, map metres (x, z); at least two points. */
  route: ReadonlyArray<{ x: number; z: number }>;
  /** Pace on the route, m/s (default the profile's steady pace). */
  speed?: number;
  /** Rowers shown (default every oar seat) and men sitting on the floor (default none). */
  crew?: number;
  passengers?: number;
  /** Coats: red for the army boats, blue for Continentals, brown for the rest. */
  side?: NpcBoatSide;
  /** Seconds after the level is up before it sets off (default 0). */
  delay?: number;
  /** Waits on its oars until this mission flag is set (then `delay` counts from that moment). */
  goFlag?: string;
  /** Taken away when this mission flag is set. */
  removeFlag?: string;
  /** At the end of the route: stay (rests on its oars) or go (default stay). */
  atEnd?: 'stay' | 'remove';
  /** Lateral offset from the route, m, right of travel positive (default 0). */
  offset?: number;
  /** Where on the route it starts, 0 to 1 (default 0). */
  at?: number;
}

/** Boats farther than this from the viewer are not drawn or posed, m. */
export const FAR_HIDE = 900;
/** Boats made on each preset (the rest of the list is dropped with a warning). */
export const MAX_NPC_BOATS: Readonly<Record<PresetId, number>> = {
  low: 4,
  medium: 6,
  high: 8,
  ultra: 8,
};
/** Seconds between looks at the mission flags. */
const FLAG_POLL = 0.5;
/** Lean of a rower's body over a stroke, radians each way. */
const LEAN = 0.22;

/** Oar gear for a speed: the gear whose pace is nearest, `rest` when the boat is all but still. */
export function gearForSpeed(
  p: Pick<BoatProfile, 'slow' | 'steady' | 'hard'>,
  v: number,
): BoatGear {
  if (v < 0.05) return 'rest';
  if (v >= (p.steady + p.hard) / 2) return 'hard';
  if (v >= (p.slow + p.steady) / 2) return 'steady';
  return 'slow';
}

export interface NpcBoatSimSave {
  s: number;
  speed: number;
  stroke: number;
  clock: number;
  moving: boolean;
  arrived: boolean;
}

/** A checkpoint's NPC boats: each by id (a boat the layout no longer has is skipped). */
export interface NpcBoatsSave {
  boats: Array<{ id: string; wait: number | null; removed: boolean; sim: NpcBoatSimSave }>;
}

/** The kinematics of one NPC boat: arc length along the route, speed, stroke phase and a small bob. */
export class NpcBoatSim {
  readonly spline: CorridorSpline;
  readonly profile: BoatProfile;
  readonly target: number;
  s: number;
  speed = 0;
  /** Stroke cycles rowed (fractional part = phase). */
  stroke = 0;
  clock = 0;
  /** Under way (or finished). */
  moving = false;
  arrived = false;
  readonly pose: BoatPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  readonly prev: BoatPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  /** Oars working, for the view: `holdLow` is never set. */
  readonly oars = { holdLow: false, effective: 'rest' as BoatGear, stroke: 0 };
  private readonly sample: SplineSample = newSample();
  private readonly phase: number;
  private readonly offset: number;
  private readonly sink: number;

  constructor(
    def: Pick<NpcBoatDef, 'id' | 'route' | 'speed' | 'offset' | 'at'>,
    profile: BoatProfile,
    private readonly waterY: number,
    load: number,
  ) {
    this.profile = profile;
    this.spline = new CorridorSpline(def.route.map((p) => ({ x: p.x, z: p.z })));
    this.target = def.speed ?? profile.steady;
    this.s = Math.min(1, Math.max(0, def.at ?? 0)) * this.spline.length;
    this.offset = def.offset ?? 0;
    this.sink = sinkAt(profile, load);
    // A stable phase from the id, so two boats never bob together.
    let h = 0;
    for (let i = 0; i < def.id.length; i++) h = (h * 31 + def.id.charCodeAt(i)) >>> 0;
    this.phase = (h % 628) / 100;
    this.place();
    Object.assign(this.prev, this.pose);
  }

  /** Durable state for a checkpoint. */
  capture(): NpcBoatSimSave {
    return {
      s: this.s,
      speed: this.speed,
      stroke: this.stroke,
      clock: this.clock,
      moving: this.moving,
      arrived: this.arrived,
    };
  }

  restore(v: NpcBoatSimSave): void {
    this.s = Math.min(this.spline.length, Math.max(0, v.s));
    this.speed = v.speed;
    this.stroke = v.stroke;
    this.clock = v.clock;
    this.moving = v.moving;
    this.arrived = v.arrived;
    this.oars.effective = gearForSpeed(this.profile, this.speed);
    this.oars.stroke = this.stroke;
    this.place();
    Object.assign(this.prev, this.pose);
  }

  /** Sets off now. */
  go(): void {
    if (!this.arrived) this.moving = true;
  }

  step(dt: number): void {
    this.clock += dt;
    Object.assign(this.prev, this.pose);
    if (this.moving && !this.arrived) {
      const p = this.profile;
      const left = this.spline.length - this.s;
      const stopAt = (this.speed * this.speed * p.stopSeconds) / (2 * Math.max(0.1, this.target));
      const want =
        left <= stopAt + 0.01 ? Math.max(0, Math.min(this.target, left / 2)) : this.target;
      const rate = want > this.speed ? this.target / p.accelSeconds : this.target / p.stopSeconds;
      this.speed += Math.max(-rate * dt, Math.min(rate * dt, want - this.speed));
      this.s = Math.min(this.spline.length, this.s + this.speed * dt);
      if (this.s >= this.spline.length - 0.05 && this.speed < 0.08) {
        this.s = this.spline.length;
        this.speed = 0;
        this.arrived = true;
      }
    }
    const gear = gearForSpeed(this.profile, this.speed);
    this.oars.effective = gear;
    if (gear !== 'rest') {
      const spm = this.profile.strokeRate[gear];
      this.stroke += (spm / 60) * dt;
    }
    this.oars.stroke = this.stroke;
    this.place();
  }

  private place(): void {
    const sm = this.spline.sample(this.s, this.sample);
    const t = this.clock;
    const o = this.pose;
    const cr = Math.cos(sm.heading);
    const sr = Math.sin(sm.heading);
    o.x = sm.x + cr * this.offset;
    o.z = sm.z + sr * this.offset;
    o.y = this.waterY - this.sink + 0.03 * Math.sin(t * 1.3 + this.phase);
    o.yaw = sm.heading;
    o.pitch = 0.012 * Math.sin(t * 1.1 + this.phase * 1.7);
    o.roll = 0.02 * Math.sin(t * 0.9 + this.phase * 0.6);
  }
}

// --- the crew: one instanced draw of small seated figures -----------------------------------------

const COATS: Readonly<Record<NpcBoatSide, number>> = {
  british: 0x9b3a2e,
  continental: 0x2f4670,
  civilian: 0x5d4a35,
};
const SKIN = 0xc79a78;
const HAT = 0x1e1c1a;
const BREECHES = 0xb9a98a;
const STOCKING = 0xcfc8b8;

/** A seated man facing -z with the origin on the seat, about 60 triangles per box part. */
export function seatedMan(side: NpcBoatSide): BufferGeometry {
  const part = (
    g: BufferGeometry,
    x: number,
    y: number,
    z: number,
    hex: number,
  ): BufferGeometry => {
    const out = g.index ? g.toNonIndexed() : g;
    out.deleteAttribute('uv');
    out.translate(x, y, z);
    paint(out, hex);
    return out;
  };
  const coat = COATS[side];
  const parts = [
    part(new BoxGeometry(0.36, 0.52, 0.22), 0, 0.38, 0, coat),
    part(new BoxGeometry(0.1, 0.1, 0.46), -0.22, 0.52, -0.25, coat),
    part(new BoxGeometry(0.1, 0.1, 0.46), 0.22, 0.52, -0.25, coat),
    part(new SphereGeometry(0.1, 6, 4), 0, 0.77, 0, SKIN),
    part(new BoxGeometry(0.3, 0.07, 0.3), 0, 0.88, 0, HAT),
    part(new BoxGeometry(0.3, 0.14, 0.4), 0, 0.1, -0.2, BREECHES),
    part(new BoxGeometry(0.28, 0.4, 0.12), 0, -0.14, -0.42, STOCKING),
  ];
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('seated man merge failed');
  return merged;
}

/** One instanced mesh of seated men (boat view space: bow -z). */
export class CrewFigures {
  readonly mesh: InstancedMesh;
  private readonly seats: Seat[];
  private readonly rowers: number;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly qx = new Quaternion();
  private readonly v = new Vector3();
  private readonly one = new Vector3(1, 1, 1);
  private readonly axisX = new Vector3(1, 0, 0);
  private readonly axisY = new Vector3(0, 1, 0);
  private lastStroke = -1;
  private readonly motion: CrewMotion = { dz: 0, dy: 0, lean: 0 };

  constructor(profile: BoatProfile, def: Pick<NpcBoatDef, 'crew' | 'passengers' | 'side'>) {
    const oars = crewSeats(profile, true);
    const rowers = oars.slice(0, Math.max(0, def.crew ?? oars.length));
    const floor = passengerSeats(profile, true).slice(0, Math.max(0, def.passengers ?? 0));
    this.seats = [...rowers, ...floor];
    this.rowers = rowers.length;
    const material = new MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9 });
    this.mesh = new InstancedMesh(
      seatedMan(def.side ?? 'civilian'),
      material,
      Math.max(1, this.seats.length),
    );
    this.mesh.count = this.seats.length;
    this.mesh.name = 'boat-crew';
    this.mesh.castShadow = false;
    this.mesh.frustumCulled = false;
    this.pose(0, false, true);
  }

  get count(): number {
    return this.seats.length;
  }

  /** Poses the men: rowers lean and reach with the stroke, the rest sit still. */
  pose(stroke: number, rowing: boolean, force = false): void {
    // A boat that is not rowing and was not rowing last frame has nothing to move.
    const key = rowing ? stroke : -2;
    if (!force && key === this.lastStroke) return;
    this.lastStroke = key;
    for (let i = 0; i < this.seats.length; i++) {
      const seat = this.seats[i]!;
      const rower = i < this.rowers;
      const mo = crewMotion(i, stroke, rower, rowing, this.motion);
      this.v.set(seat.x, seat.y + mo.dy, -(seat.z + mo.dz));
      this.q.setFromAxisAngle(this.axisY, seat.heading);
      if (mo.lean !== 0) {
        this.qx.setFromAxisAngle(this.axisX, mo.lean * (rower ? LEAN : 1));
        this.q.multiply(this.qx);
      }
      this.m.compose(this.v, this.q, this.one);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardNodeMaterial).dispose();
    this.mesh.dispose();
  }
}

// --- the manager -------------------------------------------------------------------------------------

export interface NpcBoatsOptions {
  /** Where the boats go (the level group or the scene). */
  parent: Object3D;
  defs: readonly NpcBoatDef[];
  /** The water surface they float on, m. */
  waterY: number;
  preset: PresetId;
  /** Kit hulls (not on Low): the render system and the texture tier. */
  kit?: { render: RenderSystem; tier: TierId } | null;
  /**
   * Ground height. With it, a route is slid at both ends until the hull rests on the beach (the
   * start with the stern, the end with the bow), as the player's boat is on a mission route.
   */
  ground?: (x: number, z: number) => number;
  /** Where the viewer stands, for hiding far boats. */
  viewer: () => { x: number; z: number };
  /** The mission's flags (default `mission.state`); null when there is no mission. */
  flags?: () => Readonly<Record<string, unknown>> | null;
}

interface Entry {
  def: NpcBoatDef;
  sim: NpcBoatSim;
  visual: BoatVisual;
  crew: CrewFigures;
  /** Seconds left before it sets off, or null while it waits on a flag. */
  wait: number | null;
  removed: boolean;
  drawn: boolean;
  lerped: BoatPose;
}

export interface NpcBoatView {
  id: string;
  profile: string;
  state: 'waiting' | 'moving' | 'arrived' | 'removed';
  progress: number;
  speed: number;
  crew: number;
  hull: 'procedural' | 'kit';
  drawn: boolean;
}

export class NpcBoats {
  private readonly entries: Entry[] = [];
  private readonly group = new Group();
  private readonly byId = new Map<string, Entry>();
  private pollIn = 0;
  private disposed = false;

  constructor(
    private readonly engine: Engine,
    private readonly o: NpcBoatsOptions,
  ) {
    this.group.name = 'npc-boats';
    o.parent.add(this.group);
    const cap = MAX_NPC_BOATS[o.preset];
    if (o.defs.length > cap)
      log.warn(`npc boats: ${o.defs.length} defined, ${cap} kept on ${o.preset}`);
    for (const def of o.defs.slice(0, cap)) this.make(def);
    if (o.preset !== 'low' && o.kit) void this.dressWithKit(o.kit);
  }

  private make(def: NpcBoatDef): void {
    const profile = boatProfile(def.profile);
    const crew = new CrewFigures(profile, def);
    const route = this.o.ground
      ? fitRouteToShore(def.route, profile, this.o.ground, this.o.waterY, true).points
      : def.route;
    const sim = new NpcBoatSim({ ...def, route }, profile, this.o.waterY, crew.count);
    const visual = new BoatVisual(profile, { castShadow: false });
    visual.root.add(crew.mesh);
    this.group.add(visual.root);
    const wait = def.goFlag !== undefined ? null : (def.delay ?? 0);
    const e: Entry = {
      def,
      sim,
      visual,
      crew,
      wait,
      removed: false,
      drawn: true,
      lerped: { ...sim.pose },
    };
    this.entries.push(e);
    this.byId.set(def.id, e);
  }

  /** Swaps in the kit hull where the profile has one; a boat keeps its procedural hull if it fails. */
  private async dressWithKit(ctx: { render: RenderSystem; tier: TierId }): Promise<void> {
    const makers = new Map<string, (() => import('./boat-kit').BoatKit) | null>();
    for (const e of this.entries) {
      const id = e.sim.profile.id;
      if (!makers.has(id)) makers.set(id, await loadBoatKitFactory(e.sim.profile, ctx));
      const make = makers.get(id);
      if (this.disposed) return;
      if (make && !e.removed) e.visual.useKit(make(), { oars: 'instanced', everySeat: true });
    }
  }

  /** Sets a boat off now (also what the flag does). */
  go(id: string): boolean {
    const e = this.byId.get(id);
    if (!e || e.removed) return false;
    e.wait = 0;
    return true;
  }

  /** Takes a boat away (hull and crew). */
  remove(id: string): boolean {
    const e = this.byId.get(id);
    if (!e || e.removed) return false;
    e.removed = true;
    e.visual.root.visible = false;
    return true;
  }

  private flagSet(
    flags: Readonly<Record<string, unknown>> | null,
    name: string | undefined,
  ): boolean {
    if (!flags || name === undefined) return false;
    const v = flags[name];
    return v !== undefined && v !== false && v !== 0 && v !== '';
  }

  private readFlags(): Readonly<Record<string, unknown>> | null {
    if (this.o.flags) return this.o.flags();
    if (!this.engine.hasCommand('mission.state')) return null;
    const st = this.engine.command('mission.state') as { flags?: Record<string, unknown> } | null;
    return st?.flags ?? null;
  }

  /** Fixed step: waits, flags and the boats' own motion. */
  step(dt: number): void {
    this.pollIn -= dt;
    const polling = this.pollIn <= 0;
    let flags: Readonly<Record<string, unknown>> | null = null;
    let read = false;
    for (const e of this.entries) {
      if (e.removed) continue;
      const needFlag = e.def.goFlag !== undefined || e.def.removeFlag !== undefined;
      if (polling && needFlag) {
        if (!read) {
          flags = this.readFlags();
          read = true;
        }
        if (this.flagSet(flags, e.def.removeFlag)) {
          this.remove(e.def.id);
          continue;
        }
        if (e.wait === null && this.flagSet(flags, e.def.goFlag)) e.wait = e.def.delay ?? 0;
      }
      if (e.wait !== null && !e.sim.moving) {
        e.wait -= dt;
        if (e.wait <= 0) e.sim.go();
      }
      e.sim.step(dt);
      if (e.sim.arrived && e.def.atEnd === 'remove') this.remove(e.def.id);
    }
    if (polling) this.pollIn = FLAG_POLL;
  }

  /** Each frame: pose the visible boats between the last two steps. */
  frame(alpha: number): void {
    const view = this.o.viewer();
    const far2 = FAR_HIDE * FAR_HIDE;
    for (const e of this.entries) {
      if (e.removed) continue;
      const p = e.sim.pose;
      const near = (p.x - view.x) ** 2 + (p.z - view.z) ** 2 <= far2;
      if (near !== e.drawn) {
        e.drawn = near;
        e.visual.root.visible = near;
      }
      if (!near) continue;
      lerpPose(e.sim.prev, p, alpha, e.lerped);
      e.visual.update(e.lerped, e.sim.oars);
      e.crew.pose(e.sim.oars.stroke, e.sim.oars.effective !== 'rest');
    }
  }

  capture(): NpcBoatsSave {
    return {
      boats: this.entries.map((e) => ({
        id: e.def.id,
        wait: e.wait,
        removed: e.removed,
        sim: e.sim.capture(),
      })),
    };
  }

  /** Puts the boats back as captured; a boat the save does not name keeps its layout start. */
  restore(save: NpcBoatsSave | null): void {
    if (!save) return;
    for (const b of save.boats) {
      const e = this.byId.get(b.id);
      if (!e) continue;
      e.sim.restore(b.sim);
      e.wait = b.wait;
      e.removed = b.removed;
      e.drawn = !b.removed;
      e.visual.root.visible = !b.removed;
      e.lerped = { ...e.sim.pose };
    }
    this.pollIn = 0;
  }

  view(): NpcBoatView[] {
    return this.entries.map((e) => ({
      id: e.def.id,
      profile: e.def.profile,
      state: e.removed
        ? 'removed'
        : e.sim.arrived
          ? 'arrived'
          : e.sim.moving
            ? 'moving'
            : 'waiting',
      progress: Math.round((e.sim.s / e.sim.spline.length) * 1000) / 1000,
      speed: Math.round(e.sim.speed * 100) / 100,
      crew: e.crew.count,
      hull: e.visual.usesKit ? 'kit' : 'procedural',
      drawn: e.drawn && !e.removed,
    }));
  }

  dispose(): void {
    this.disposed = true;
    for (const e of this.entries) {
      e.crew.dispose();
      e.visual.dispose();
    }
    this.entries.length = 0;
    this.byId.clear();
    this.group.removeFromParent();
  }
}

/** Makes the boats and wires the step, the frame, the commands and the debug panel; returns the remover. */
export function attachNpcBoats(
  engine: Engine,
  options: NpcBoatsOptions,
): { boats: NpcBoats; dispose: () => void } {
  const boats = new NpcBoats(engine, options);
  const disposers = [
    engine.addStepSystem('npc-boats', (_w, dt) => boats.step(dt)),
    engine.addFrameSystem('npc-boats-view', (alpha) => boats.frame(alpha)),
    engine.addStateSection('npcBoats', () => boats.view()),
    engine.addCommand('npcboat.state', () => boats.view()),
    engine.addCommand('npcboat.go', (id) => boats.go(String(id))),
    engine.addCommand('npcboat.remove', (id) => boats.remove(String(id))),
    engine.addCommand('npcboat.capture', () => boats.capture()),
    engine.addCommand('npcboat.restore', (save) => boats.restore(save as NpcBoatsSave | null)),
    engine.debug.register('NPC boats', (ui) => {
      ui.text('boats', () => {
        const v = boats.view();
        return `${v.filter((b) => b.state === 'moving').length} moving / ${v.length}`;
      });
      ui.text('drawn', () => String(boats.view().filter((b) => b.drawn).length));
      ui.text(
        'list',
        () =>
          boats
            .view()
            .map((b) => `${b.id} ${b.state} ${(b.progress * 100).toFixed(0)}%`)
            .join(', ') || '-',
      );
    }),
    () => boats.dispose(),
  ];
  return {
    boats,
    dispose: () => {
      for (const d of disposers.reverse()) d();
    },
  };
}
