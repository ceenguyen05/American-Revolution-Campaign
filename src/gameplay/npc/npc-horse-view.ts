/**
 * Riderless NPC horses drawn with the art horse (E-28). The NPC view keeps one instanced box
 * draw for the horses of mounted men; the horse a rider lost (E-27: it gallops off, stands or
 * lies) is drawn here with the same `HorseVisual` as the player's horse, legs swinging with
 * its gait. A small pool: at most `MAX_ART_HORSES` at once, the rest stay boxes. `draw`
 * answers false until the glb is loaded (or when this build has no art horse), and the NPC
 * view then draws the box as before.
 */
import type { Scene } from 'three/webgpu';
import { horseKit, requestHorseKit } from '../horse/horse-kit';
import { DEFAULT_HORSE_PROFILE, horseProfile, type HorseProfile } from '../horse/horse-profiles';
import { strideRate, type HorsePose } from '../horse/horse-sim';
import { HorseVisual, type HorseVisualState } from '../horse/horse-view';
import { HORSE_HIT } from '../horse/horse-hit-tuning';
import type { NpcAgent } from './npc-world';

export const MAX_ART_HORSES = 8;
/**
 * E-33: the Low preset's cap. An art horse is 11 draws at every LOD (body, four upper and four
 * lower legs, tack; LOD only thins the triangles) and about 8.7k triangles at LOD0, so eight
 * are 88 draws; the rest of the riderless horses stay in the box draw (one draw for all).
 */
export const LOW_ART_HORSES = 4;
/** Longest frame step the stride advances by, s (a hitch does not spin the legs). */
const MAX_DT = 0.1;

interface Entry {
  visual: HorseVisual;
  phase: number;
  seen: boolean;
}

export class NpcHorsePool {
  private readonly entries = new Map<string, Entry>();
  private readonly profile: HorseProfile = horseProfile(DEFAULT_HORSE_PROFILE);
  private readonly pose: HorsePose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  private readonly state: HorseVisualState = {
    speed: 0,
    phase: 0,
    downLeft: 0,
    dead: false,
    deadFor: 0,
  };
  private last = 0;
  private dt = 0;

  constructor(
    private readonly scene: Scene,
    private readonly cap: number = MAX_ART_HORSES,
  ) {
    void requestHorseKit();
  }

  /** Horses drawn by the pool now. */
  get count(): number {
    return this.entries.size;
  }

  /** Call once per frame before `draw`; `nowSeconds` is any steady clock. */
  begin(nowSeconds: number): void {
    this.dt = this.last > 0 ? Math.min(MAX_DT, Math.max(0, nowSeconds - this.last)) : 0;
    this.last = nowSeconds;
    for (const e of this.entries.values()) e.seen = false;
  }

  /**
   * Draws the riderless horse of `a` at (x, y, z) heading `yaw` (radians, rotation.y =
   * -yaw), `fall` 0 standing to 1 lying. False when it is not drawn here (no art horse yet,
   * or the pool is full): the caller draws its box.
   */
  draw(
    a: NpcAgent,
    x: number,
    y: number,
    z: number,
    yaw: number,
    fall: number,
    viewerDistance: number,
  ): boolean {
    if (!horseKit()) return false;
    let e = this.entries.get(a.id);
    if (!e) {
      if (this.entries.size >= this.cap) return false;
      const visual = new HorseVisual(this.profile, { castShadow: false });
      this.scene.add(visual.root);
      e = { visual, phase: 0, seen: true };
      this.entries.set(a.id, e);
    }
    e.seen = true;
    const st = a.st;
    const dead = st.horse === 'dead';
    // A running horse slows as the fright wears off (npc-world stepHorse).
    const speed =
      st.horse === 'run'
        ? this.profile.speed.gallop * (1 - 0.7 * Math.min(1, (st.ht ?? 0) / 6))
        : 0;
    e.phase += strideRate(this.profile, speed) * this.dt;
    const s = this.state;
    s.speed = speed;
    s.phase = e.phase;
    s.downLeft = 0;
    s.dead = dead;
    s.deadFor = dead ? fall * HORSE_HIT.collapseSeconds : 0;
    const p = this.pose;
    p.x = x;
    p.y = y;
    p.z = z;
    p.yaw = yaw;
    e.visual.update(p, s);
    e.visual.setViewerDistance(viewerDistance);
    return true;
  }

  /** Call once per frame after the last `draw`: frees horses no agent asked for. */
  end(): void {
    for (const [id, e] of this.entries)
      if (!e.seen) {
        e.visual.dispose();
        this.entries.delete(id);
      }
  }

  dispose(): void {
    for (const e of this.entries.values()) e.visual.dispose();
    this.entries.clear();
  }
}
