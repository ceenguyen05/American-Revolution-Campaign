/**
 * Gun crews (E-19): the battery that ties each field piece to the gun-drill men of an NPC world.
 *
 * Mission data gives a crew group the behavior `gun-drill` (`setBehavior g-crew1 gun-drill`). Each
 * such group takes the nearest unclaimed piece within `BIND_RANGE` m of its men. Its first three
 * living men (two on Low) become the commander, the muzzle man and the vent man; the rest of the
 * group stands about as the data put them. The drill clock (gun-drill.ts) runs for every piece all
 * the time, so the cadence holds whatever the distance; what is shown depends on how near the
 * viewer is (spec section 6):
 *
 * - the nearest crew inside `GUN_LOD.full` runs the whole drill: the men walk to their stations and
 *   lean to the work, the tools move, the piece rolls back;
 * - other pieces inside `GUN_LOD.mid` fire on the clock with the flash and smoke but their men stand idle;
 * - beyond that, the report only.
 *
 * The men are written straight into the world's agent state after the NPC step (their behavior is
 * a plain stand), so the dressed view walks them by the change of position and leans them to
 * `st.drill` (npc-view.ts `bodyLean`). No allocation per step.
 */
import type { NpcAgent, NpcWorld } from '../npc/npc-world';
import { angleDiff } from '../npc/perception';
import { DrillProps, GunDrill } from './gun-drill';
import {
  CREW_TURN,
  CREW_WALK,
  GUN_BEHAVIOR,
  GUN_LOD,
  LEAD_SECONDS,
  ROLES,
  STATIONS,
  VARIANT_CREW,
  activeCap,
  crewCap,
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
/** The scan for crews that took the behavior up, or let it go, runs this often, steps (2 Hz). */
const REBIND_STEPS = 30;
/** A man this close to his station counts as arrived, m. */
const ARRIVED = 0.3;

export class GunPiece {
  readonly drill: GunDrill;
  readonly props = new DrillProps();
  /** The crew group, or null for a piece nobody serves. */
  group: string | null = null;
  /** The men by role (`ROLES` order: commander, muzzle, vent); null where nobody stands. */
  readonly men: Array<NpcAgent | null> = [null, null, null];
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
    if (this.steps % REBIND_STEPS === 0) this.rebind();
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
      else if (p.posed) this.unpose(p);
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
    // Let go of a crew whose men have another order now, or are all down.
    for (const p of this.pieces) {
      if (p.group !== null && !seen.includes(p.group)) this.unbind(p);
    }
    for (const group of seen) {
      let piece = this.pieces.find((p) => p.group === group);
      if (!piece) piece = this.claim(group);
      if (piece) this.assign(piece);
    }
  }

  /** The nearest free piece to the group's men within `BIND_RANGE`, now theirs. */
  private claim(group: string): GunPiece | undefined {
    const men = this.world.livingOf(group);
    if (men.length === 0) return undefined;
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
      const d = Math.hypot(p.site.x - cx, p.site.z - cz);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (!best) return undefined;
    best.group = group;
    // A Brunswick or Hessian crew serves in the German manner (no sponging between rounds).
    const side = men[0]?.side;
    best.drill.setVariant(side === 'hessian' ? 'german' : 'standard');
    best.drill.seek(phaseOf(best.site.id));
    return best;
  }

  private unbind(p: GunPiece): void {
    this.unpose(p);
    p.group = null;
    p.men.fill(null);
  }

  /** Gives the first living men their roles (two on Low). */
  private assign(p: GunPiece): void {
    const living = p.group === null ? [] : this.world.livingOf(p.group);
    const want = Math.min(crewCap(this.options.presetId), VARIANT_CREW[p.drill.variant]);
    for (let i = 0; i < ROLES.length; i++) {
      const man = i < want ? (living[i] ?? null) : null;
      if (p.men[i] !== man && p.men[i]) this.clearMan(p.men[i] as NpcAgent);
      p.men[i] = man;
    }
  }

  // --- the nearest crew works, the rest fire ------------------------------------------------

  private pickLods(): void {
    const crowd = this.crowd;
    crowd.length = 0;
    for (const p of this.pieces) if (p.active) crowd.push(p);
    crowd.sort(byDistance);
    const cap = activeCap(this.options.presetId);
    let fullGiven = false;
    for (let i = 0; i < crowd.length; i++) {
      const p = crowd[i] as GunPiece;
      const wasFull = p.lod === 'full';
      const wasShown = p.lod !== 'audio';
      const fullRange = wasFull ? GUN_LOD.fullExit : GUN_LOD.full;
      const midRange = wasShown ? GUN_LOD.midExit : GUN_LOD.mid;
      if (!fullGiven && p.crewCount > 0 && p.distance <= fullRange && i < cap) {
        p.lod = 'full';
        fullGiven = true;
      } else if (p.distance <= midRange && i < cap) p.lod = 'timer';
      else p.lod = 'audio';
    }
    for (const p of this.pieces) if (!p.active) p.lod = 'audio';
  }

  // --- the men ---------------------------------------------------------------------------

  private moveCrew(p: GunPiece, dt: number): void {
    const d = p.drill;
    const next = d.stageLen - d.stageT < LEAD_SECONDS;
    const stage = next ? this.nextStage(d) : d.stage;
    const here = d.stage;
    const s = p.site;
    const c = Math.cos(s.rotY);
    const sn = Math.sin(s.rotY);
    const swing = Math.sin(p.props.yaw);
    for (let i = 0; i < ROLES.length; i++) {
      const man = p.men[i];
      if (!man) continue;
      const role = ROLES[i] as (typeof ROLES)[number];
      const to: Station = STATIONS[stage][role];
      // The commander's feet follow the trail as he swings the piece.
      const lx = to.x + (role === 'commander' ? swing * to.z : 0);
      const tx = s.x + lx * c + to.z * sn;
      const tz = s.z - lx * sn + to.z * c;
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
      const want = arrived
        ? Math.atan2(fx - st.x, -(fz - st.z))
        : Math.atan2(ddx, -ddz);
      const turn = Math.max(-CREW_TURN * dt, Math.min(CREW_TURN * dt, angleDiff(want, st.heading)));
      st.heading = angleDiff(st.heading + turn, 0);
      const action = arrived && stage === here ? to.action : 'none';
      st.drill = action;
      st.drillT = d.actionT;
    }
    p.posed = true;
  }

  private nextStage(d: GunDrill): DrillStage {
    const seq = d.stages;
    return seq[(d.index + 1) % seq.length] as DrillStage;
  }

  private unpose(p: GunPiece): void {
    for (const m of p.men) if (m) this.clearMan(m);
    p.posed = false;
  }

  private clearMan(m: NpcAgent): void {
    if (isGunAction(m.st.drill)) {
      m.st.drill = 'none';
      m.st.drillT = 0;
    }
  }
}
