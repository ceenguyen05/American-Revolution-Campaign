/**
 * Gun crews (E-19): the battery that ties each field piece to the gun-drill men of an NPC world.
 *
 * Mission data gives a crew group the behavior `gun-drill` (`setBehavior g-crew1 gun-drill`). Each
 * such group takes the nearest unclaimed piece within `BIND_RANGE` m of its men, and one more for
 * every further full crew it has (a group of six beside two guns serves both). Per piece three
 * living men (two on Low) become the commander, the muzzle man and the vent man; up to three spare
 * men stand by behind the first piece. A wavering crew drills at a quarter rate and a broken one
 * leaves the piece. The drill clock (gun-drill.ts) runs for every piece all
 * the time, so the cadence holds whatever the distance; what is shown depends on how near the
 * viewer is (spec section 6):
 *
 * - the nearest crews (`fullCap`: one on Low) inside `GUN_LOD.full` run the whole drill: the men walk to their stations and
 *   lean to the work, the tools move, the piece rolls back;
 * - other pieces inside `GUN_LOD.mid` fire on the clock with the flash and smoke; their men stand idle at the piece;
 * - beyond that, the report only.
 *
 * The men are written straight into the world's agent state after the NPC step (their behavior is
 * a plain stand), so the dressed view walks them by the change of position and leans them to
 * `st.drill` (npc-view.ts `bodyLean`). No allocation per step.
 */
import { enemies } from '../npc/npc-combat-tuning';
import type { NpcAgent, NpcWorld } from '../npc/npc-world';
import { angleDiff } from '../npc/perception';
import { DrillProps, GunDrill } from './gun-drill';
import {
  CANISTER_RANGE,
  CANISTER_RELEASE,
  CREW_TURN,
  CREW_WALK,
  GUN_BEHAVIOR,
  GUN_LOD,
  LEAD_SECONDS,
  RECOIL,
  ROLES,
  STANDBY,
  STATIONS,
  UNDER_FIRE_RATE,
  VARIANT_CREW,
  activeCap,
  crewCap,
  fullCap,
  isGunAction,
  type DrillStage,
  type DrillVariant,
  type Station,
} from './gun-tuning';

/** A piece's rest position and facing on the ground (the level places the prop). */
export interface GunSite {
  id: string;
  x: number;
  y: number;
  z: number;
  /** The prop's rotation about +Y, radians (the muzzle is local -Z). */
  rotY: number;
}

export type GunLod = 'full' | 'timer' | 'audio';

/** A group takes a piece when its men stand within this of it, m. */
export const BIND_RANGE = 14;
/** A group that was driven off goes back to the piece it last served from this far, m. */
export const RETURN_RANGE = 40;
/** The scan for crews that took the behavior up, or let it go, runs this often, steps (2 Hz). */
const REBIND_STEPS = 30;
/** A man this close to his station counts as arrived, m. */
const ARRIVED = 0.3;
/** Where in its round a freshly served piece starts (0..1), and the spread between pieces. */
const FIRST_PHASE = 0.45;
const FIRST_SPREAD = 0.3;

export class GunPiece {
  readonly drill: GunDrill;
  readonly props = new DrillProps();
  /** The crew group, or null for a piece nobody serves. */
  group: string | null = null;
  /** The round its crew fires when no enemy is near (German manner for a Brunswick crew). */
  base: DrillVariant = 'standard';
  /** The side its crew fights on (for the range to the nearest enemy). */
  side: NpcAgent['side'] | null = null;
  /** The group that served it last; it has first claim when it comes back. */
  lastGroup: string | null = null;
  /** The men by role (`ROLES` order: commander, muzzle, vent); null where nobody stands. */
  readonly men: Array<NpcAgent | null> = [null, null, null];
  /** Spare men of the group, standing by behind the piece. */
  readonly extras: Array<NpcAgent | null> = [null, null, null];
  /** The drill's own facing of each man (roles, then extras): the NPC step's turning is replaced. */
  readonly headings = new Float64Array(6);
  lod: GunLod = 'audio';
  /** Metres from the viewer. */
  distance = Number.POSITIVE_INFINITY;
  /** A piece with no crew still fires on the clock when this is on (an ambient battery). */
  ambient = false;
  /** Firing is paused from outside (the debug panel, a scene). */
  held = false;
  /** Men were written this run; cleared when they are let go. */
  posed = false;

  constructor(
    readonly site: GunSite,
    phase: number,
  ) {
    this.drill = new GunDrill('standard', phase);
  }

  get crewCount(): number {
    let n = 0;
    for (const m of this.men) if (m) n++;
    return n;
  }

  /** True while the piece runs its clock: a crew stands at it, or it is set to fire alone. */
  get active(): boolean {
    return !this.held && (this.crewCount > 0 || this.ambient);
  }
}

export interface GunBatteryOptions {
  presetId: string;
  /** Called once per touch-off, for every piece whatever its distance. */
  onFire?: (piece: GunPiece) => void;
}

/** A small phase from the piece's id, so the guns of a line do not fire together. */
function phaseOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

const byDistance = (a: GunPiece, b: GunPiece): number => a.distance - b.distance;

export class GunBattery {
  readonly pieces: GunPiece[];
  /** Touch-offs so far. */
  fires = 0;
  private steps = 0;
  /** First man and head count last scanned: a restore or stage swap rebuilds the men. */
  private firstMan: NpcAgent | undefined;
  private manCount = -1;
  private readonly seen: string[] = [];
  private readonly crowd: GunPiece[] = [];

  constructor(
    private readonly world: NpcWorld,
    sites: readonly GunSite[],
    private readonly options: GunBatteryOptions,
  ) {
    this.pieces = sites.map((s) => new GunPiece(s, phaseOf(s.id)));
    this.pieces.forEach((p) => p.drill.props(p.props));
  }

  /** The piece with this id, or undefined. */
  piece(id: string): GunPiece | undefined {
    return this.pieces.find((p) => p.site.id === id);
  }

  /** Sets the round a piece fires (`standard`, `canister`, `german`, `swivel`). */
  setVariant(id: string, variant: DrillVariant): boolean {
    const p = this.piece(id);
    if (!p) return false;
    p.drill.setVariant(variant);
    return true;
  }

  /** Lets the men go: the drill actions are cleared. */
  release(): void {
    for (const p of this.pieces) this.unpose(p);
  }

  /** One fixed step after the NPC world's. `vx`, `vz`: where the viewer stands. */
  step(dt: number, vx: number, vz: number): void {
    const agents = this.world.agents;
    // A rebuilt world (restore, stage swap) holds new men: take them up at once, not at the next scan.
    const rebuilt = agents[0] !== this.firstMan || agents.length !== this.manCount;
    if (rebuilt || this.steps % REBIND_STEPS === 0) {
      this.firstMan = agents[0];
      this.manCount = agents.length;
      this.rebind();
    }
    this.steps++;
    for (const p of this.pieces) {
      const dx = p.site.x - vx;
      const dz = p.site.z - vz;
      p.distance = Math.hypot(dx, dz);
    }
    this.pickLods();
    for (const p of this.pieces) {
      if (!p.active) {
        if (p.posed) this.unpose(p);
        continue;
      }
      const r = p.drill.step(dt);
      // A new round begins: canister if the enemy has come within its range, else the usual round.
      if (r.stageChanged && p.drill.index === 0) this.chooseRound(p);
      if (r.fired) {
        this.fires++;
        this.options.onFire?.(p);
      }
      if (p.lod === 'audio') {
        if (p.posed) this.unpose(p);
        continue;
      }
      p.drill.props(p.props);
      if (p.lod === 'full') this.moveCrew(p, dt);
      else this.standCrew(p, dt);
    }
  }

  // --- who serves which piece -----------------------------------------------------------------

  private rebind(): void {
    const seen = this.seen;
    seen.length = 0;
    for (const a of this.world.agents) {
      if (a.group === null || a.behavior !== GUN_BEHAVIOR) continue;
      if (!seen.includes(a.group)) seen.push(a.group);
    }
    // Let go of a crew whose men have another order now, are all down or have broken.
    for (const p of this.pieces) {
      if (p.group === null) continue;
      if (!seen.includes(p.group) || this.broken(p.group)) this.unbind(p);
    }
    for (const group of seen) {
      if (!this.broken(group)) this.serve(group);
    }
  }

  private morale(group: string): string {
    return this.world.units.get(group)?.st.morale ?? 'steady';
  }

  private broken(group: string): boolean {
    return this.morale(group) === 'broken';
  }

  /** Gives a group its pieces (claiming or letting go as its strength asks) and its men their roles. */
  private serve(group: string): void {
    const living = this.world.livingOf(group);
    const mine = this.pieces.filter((p) => p.group === group);
    if (living.length === 0) {
      for (const p of mine) this.unbind(p);
      return;
    }
    const crew = crewCap(this.options.presetId);
    const guns = Math.max(1, Math.floor(living.length / crew));
    while (mine.length > guns) this.unbind(mine.pop() as GunPiece);
    while (mine.length < guns) {
      const next = this.claim(group, living);
      if (!next) break;
      mine.push(next);
    }
    const rate = this.morale(group) === 'steady' ? 1 : UNDER_FIRE_RATE;
    let at = 0;
    for (const p of mine) {
      p.drill.rate = rate;
      const want = Math.min(crew, VARIANT_CREW[p.drill.variant]);
      for (let i = 0; i < ROLES.length; i++)
        this.place(p, p.men, i, 0, i < want ? (living[at++] ?? null) : null);
    }
    for (let k = 0; k < mine.length; k++) {
      const p = mine[k] as GunPiece;
      for (let i = 0; i < p.extras.length; i++)
        this.place(p, p.extras, i, ROLES.length, k === 0 ? (living[at++] ?? null) : null);
    }
  }

  /** Puts `man` in a slot of the piece; the man who held it is let go. */
  private place(
    p: GunPiece,
    list: Array<NpcAgent | null>,
    i: number,
    offset: number,
    man: NpcAgent | null,
  ): void {
    const was = list[i] ?? null;
    if (was === man) return;
    if (was) this.clearMan(was);
    list[i] = man;
    if (man) p.headings[offset + i] = man.st.heading;
  }

  /**
   * The free piece the group takes: the nearest within `BIND_RANGE` of its men, or the one it
   * served before (broken and rallied) within `RETURN_RANGE`.
   */
  private claim(group: string, men: readonly NpcAgent[]): GunPiece | undefined {
    let cx = 0;
    let cz = 0;
    for (const m of men) {
      cx += m.st.x;
      cz += m.st.z;
    }
    cx /= men.length;
    cz /= men.length;
    let best: GunPiece | undefined;
    let bestD = BIND_RANGE;
    for (const p of this.pieces) {
      if (p.group !== null) continue;
      let d = Math.hypot(p.site.x - cx, p.site.z - cz);
      // Its own old piece counts as beside it, ahead of any other.
      if (p.lastGroup === group && d < RETURN_RANGE) d = 0;
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (!best) return undefined;
    best.group = group;
    best.lastGroup = group;
    // A Brunswick or Hessian crew serves in the German manner (no sponging between rounds).
    const side = men[0]?.side;
    best.base = side === 'hessian' ? 'german' : 'standard';
    best.side = men[0]?.fights ?? null;
    best.drill.setVariant(best.base);
    this.chooseRound(best);
    // Partway through the load, so the first report comes within seconds and a line of guns is uneven.
    best.drill.seek(FIRST_PHASE + FIRST_SPREAD * phaseOf(best.site.id));
    return best;
  }

  /**
   * Picks a piece's next round (called at a round's start): canister once the nearest enemy man
   * stands inside `CANISTER_RANGE`, back to the ball when he is beyond `CANISTER_RELEASE`. Only
   * round shot pieces change; a swivel keeps its round.
   */
  private chooseRound(p: GunPiece): void {
    const v = p.drill.variant;
    if (v === 'swivel' || p.side === null) return;
    let near = Number.POSITIVE_INFINITY;
    for (const a of this.world.agents) {
      if (a.st.dead || a.st.down || !enemies(p.side, a.fights)) continue;
      const d = Math.hypot(a.st.x - p.site.x, a.st.z - p.site.z);
      if (d < near) near = d;
    }
    const want: DrillVariant =
      near <= CANISTER_RANGE || (v === 'canister' && near <= CANISTER_RELEASE)
        ? 'canister'
        : p.base;
    if (want === v) return;
    p.drill.setVariant(want);
  }

  private unbind(p: GunPiece): void {
    this.unpose(p);
    p.group = null;
    p.men.fill(null);
    p.extras.fill(null);
  }

  // --- the nearest crew works, the rest fire ------------------------------------------------

  private pickLods(): void {
    const crowd = this.crowd;
    crowd.length = 0;
    for (const p of this.pieces) if (p.active) crowd.push(p);
    crowd.sort(byDistance);
    const cap = activeCap(this.options.presetId);
    let full = fullCap(this.options.presetId);
    for (let i = 0; i < crowd.length; i++) {
      const p = crowd[i] as GunPiece;
      const wasFull = p.lod === 'full';
      const wasShown = p.lod !== 'audio';
      const fullRange = wasFull ? GUN_LOD.fullExit : GUN_LOD.full;
      const midRange = wasShown ? GUN_LOD.midExit : GUN_LOD.mid;
      if (full > 0 && p.crewCount > 0 && p.distance <= fullRange && i < cap) {
        p.lod = 'full';
        full--;
      } else if (p.distance <= midRange && i < cap) p.lod = 'timer';
      else p.lod = 'audio';
    }
    for (const p of this.pieces) if (!p.active) p.lod = 'audio';
  }

  // --- the men ---------------------------------------------------------------------------

  private moveCrew(p: GunPiece, dt: number): void {
    const d = p.drill;
    // A man sets off early for the next stage, except out of a stage too short for that.
    const lead = d.stageLen > LEAD_SECONDS && d.stageLen - d.stageT < LEAD_SECONDS;
    const stage = lead ? this.nextStage(d) : d.stage;
    const swing = Math.sin(p.props.yaw);
    for (let i = 0; i < ROLES.length; i++) {
      const man = p.men[i];
      if (!man) continue;
      const role = ROLES[i] as (typeof ROLES)[number];
      const to: Station = STATIONS[stage][role];
      // The commander's feet follow the trail as he swings the piece; a man hauling follows it up.
      const lx = to.x + (role === 'commander' ? swing * to.z : 0);
      const lz = to.z + (to.action === 'gun-push' ? RECOIL.back * d.recoil01 : 0);
      this.walk(p, i, man, lx, lz, to, stage === d.stage ? to.action : 'none', dt);
    }
    for (let i = 0; i < p.extras.length; i++) {
      const man = p.extras[i];
      const to = STANDBY[i];
      if (man && to) this.walk(p, ROLES.length + i, man, to.x, to.z, to, 'none', dt);
    }
    p.posed = true;
  }

  /** The idle crew of a middle-distance piece: on their feet at the gun, not working it. */
  private standCrew(p: GunPiece, dt: number): void {
    for (let i = 0; i < ROLES.length; i++) {
      const man = p.men[i];
      const to: Station = STATIONS.prime[ROLES[i] as (typeof ROLES)[number]];
      if (man) this.walk(p, i, man, to.x, to.z, to, 'none', dt);
    }
    for (let i = 0; i < p.extras.length; i++) {
      const man = p.extras[i];
      const to = STANDBY[i];
      if (man && to) this.walk(p, ROLES.length + i, man, to.x, to.z, to, 'none', dt);
    }
    p.posed = true;
  }

  /** One step of a man toward the gun-frame point `(lx, lz)`, facing his work once he is there. */
  private walk(
    p: GunPiece,
    slot: number,
    man: NpcAgent,
    lx: number,
    lz: number,
    to: Station,
    action: string,
    dt: number,
  ): void {
    const s = p.site;
    const c = Math.cos(s.rotY);
    const sn = Math.sin(s.rotY);
    const tx = s.x + lx * c + lz * sn;
    const tz = s.z - lx * sn + lz * c;
    const fx = s.x + to.fx * c + to.fz * sn;
    const fz = s.z - to.fx * sn + to.fz * c;
    const st = man.st;
    const ddx = tx - st.x;
    const ddz = tz - st.z;
    const dist = Math.hypot(ddx, ddz);
    const stepLen = CREW_WALK * dt;
    if (dist <= stepLen) {
      st.x = tx;
      st.z = tz;
    } else {
      st.x += (ddx / dist) * stepLen;
      st.z += (ddz / dist) * stepLen;
    }
    // Face where he walks, then the work once he has arrived.
    const arrived = dist <= ARRIVED;
    const want = arrived ? Math.atan2(fx - st.x, -(fz - st.z)) : Math.atan2(ddx, -ddz);
    const was = p.headings[slot] as number;
    const turn = Math.max(-CREW_TURN * dt, Math.min(CREW_TURN * dt, angleDiff(want, was)));
    const heading = angleDiff(was + turn, 0);
    p.headings[slot] = heading;
    st.heading = heading;
    st.drill = arrived ? action : 'none';
    st.drillT = p.drill.actionT;
  }

  private nextStage(d: GunDrill): DrillStage {
    const seq = d.stages;
    return seq[(d.index + 1) % seq.length] as DrillStage;
  }

  private unpose(p: GunPiece): void {
    for (const m of p.men) if (m) this.clearMan(m);
    for (const m of p.extras) if (m) this.clearMan(m);
    p.posed = false;
  }

  private clearMan(m: NpcAgent): void {
    if (isGunAction(m.st.drill)) {
      m.st.drill = 'none';
      m.st.drillT = 0;
    }
  }
}
