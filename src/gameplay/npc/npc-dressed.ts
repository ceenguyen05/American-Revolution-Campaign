/**
 * Dressed NPCs (E-11c): men whose character has a pool (militia-man, civilian-farmer) are drawn
 * as animated pool members instead of the placeholder capsule. Everyone else, and anyone whose
 * files have not arrived, keeps the capsule, so a missing pack or a slow load never costs a
 * body.
 *
 * Each dressed man is an `AnimatedCharacter` in the scene's `AnimSystem` (the same pass that
 * runs the player's body and the debug crowd): this class is only his driver. The look comes
 * from the `LookBook` (seeded pool pick), the meshes from the `PoolDresser`. Detail is
 * budgeted twice. The animation system picks a LOD by distance, never finer than LOD1 for an
 * NPC (an NPC is never drawn at LOD0: 20 men at LOD0 cost 38 fps against 40 at LOD1 on an
 * Intel UHD 620), halves and quarters the animation rate with distance, freezes the pose off
 * screen and hides men who cannot be seen. On top of that the governor (crowd-tiers.ts) caps
 * how many men draw finely at the preset's budget (Low: 24 full-rig, then 60 at LOD2, the rest
 * LOD3), nearest first.
 *
 * Fallen men tip over about their feet; a man swinging the butt or reeling leans (the same
 * placeholder curve as the capsule). The pose clips for firing and loading come with ART-09.
 * Mounted men stay capsules (the seated pose is the rider's, E-08b).
 *
 * Attach (E-11d): men are not all made on the first frame their files arrive. A queue makes
 * them nearest and most visible first under a per-frame time budget (attach-queue.ts), the
 * capsule standing in until a man is dressed. Before any man of a new kind (pool, head glb,
 * outfit glb) is shown, one hidden stand-in of that kind is put in the scene under the ground
 * and the scene's shaders are compiled (`DressedOptions.compile`): the first draw of a new
 * material is a 100 to 400 ms stall on the GPU thread, so it is taken while no man of that
 * kind is visible. That warm-up only runs while something awaits `whenReady()` (a mission's
 * loading screen, which also gets the larger per-frame budget); with nobody waiting men are
 * made at once under the time budget and their shaders build lazily on first draw.
 */
import type { Scene } from 'three/webgpu';
import { FIXED_DT } from '../../core/loop';
import { log } from '../../core/log';
import type { AnimSystem } from '../../render/anim/anim-system';
import type { AnimSet, CharacterAsset } from '../../render/anim/assets';
import { AnimatedCharacter, type Placement } from '../../render/anim/character';
import { COLLAPSE_BEHAVIOR, collapseHeat, type PoseClips } from '../../render/anim/pose-clips';
import { gunLean, isGunAction } from '../gun/gun-tuning';
import { ATTACH_DEFAULTS, FramePacer, attachScore, type AttachTuning } from './attach-queue';
import { assignLodFloors, farTrimKeeps, floorCounts, type CrowdBudget } from './crowd-tiers';
import { LookBook } from './looks';
import { meleeLean } from './npc-view';
import { angleDiff } from './perception';
import type { NpcAgent, NpcWorld } from './npc-world';
import type { PoolDresser } from './pool-dress';
import type { PoolEntry } from './pool-source';

/** Parts that never draw from LOD2 on (a few pixels): everything else does. */
const FACE_PARTS: ReadonlySet<string> = new Set([
  'eyes',
  'eyebrows',
  'eyelashes',
  'teeth',
  'tongue',
]);

/** A dressed man leaves at this multiple of the dress range (the edge does not flicker). */
const RANGE_HYSTERESIS = 1.15;

/** Kinds of men one shader warm-up batch may carry (each is a hidden stand-in). */
const MAX_PRIME_KINDS = 12;

/** How far under the ground a stand-in sits, m (depth-hidden, still inside the shadow box). */
const PRIME_DEPTH = 2.5;
/** A waiting man must be this much nearer (m) than the farthest dressed man to take his place. */
const CAP_SWAP_MARGIN = 6;

/** What `whenReady()` resolves to. */
export interface CrowdReady {
  /** Men dressed now. */
  dressed: number;
  /** Dressable men still capsules (their files failed, or the wait timed out). */
  waiting: number;
  /** True when the wait gave up at its timeout. */
  timedOut: boolean;
}

interface Waiter {
  resolve(r: CrowdReady): void;
  timer: ReturnType<typeof setTimeout> | null;
}

interface PrimeJob {
  asset: CharacterAsset;
  x: number;
  y: number;
  z: number;
}

interface PrimeBatch {
  kinds: string[];
  chars: AnimatedCharacter[];
  started: boolean;
}

interface Slot {
  agent: NpcAgent;
  ch: AnimatedCharacter;
  place: Placement;
  remove: () => void;
  /** +1 falls forward, -1 backward (stable per man). */
  fallSign: number;
  distance: number;
  floor: number;
  /** The heat-collapse pose while his behavior is `collapse-heat` (E-31). */
  pose: PoseClips | null;
  /** Made while already ordered to collapse (a man who starts down): he lies, no fall. */
  spawnLying: boolean;
  /** `st.hits` last seen: a change flinches him. */
  seenHits: number;
}

export interface DressedOptions {
  scene: Scene;
  anim: AnimSystem;
  dresser: PoolDresser;
  looks: LookBook;
  budget: CrowdBudget;
  /** Called after a frame in which men were made (trailing shader warm-up hook, E-12c). */
  onMade?: () => void;
  /** True while that trailing warm-up has nothing queued or running (`whenReady` waits for it). */
  warmIdle?: () => boolean;
  /**
   * Builds the shaders (main and shadow pass) of what is in the scene, `RenderSystem.compile()`.
   * With it a hidden stand-in of each new kind of man is compiled before that kind is shown;
   * without it men are shown as soon as they are made (their shaders build on the first frames
   * that draw them, never blocking, E-12b).
   */
  compile?: () => Promise<void>;
  /** The pose clip set (ART-10b) once loaded, else null; `collapse-heat` men play it. */
  poses?: () => AnimSet | null;
  /** Clock, ms (a test seam; default `performance.now`). */
  now?: () => number;
  /** Attach pacing overrides (tests, tuning). */
  attach?: Partial<AttachTuning>;
}

function hashSign(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (h & 1) === 0 ? 1 : -1;
}

export class DressedCrowd {
  private readonly slots = new Map<string, Slot>();
  private readonly order: Slot[] = [];
  private readonly dist: number[] = [];
  private readonly floors: number[] = [];
  private readonly scratch: number[] = [];
  private readonly byDistance: number[] = [];
  private alpha = 0;
  /** Governor off (debug): every man's floor is 0. */
  governor = true;
  /** Dressing off (debug): everyone is a capsule. */
  enabled = true;
  /** Runs on dispose (state section, command and panel registrations). */
  readonly onDispose: Array<() => void> = [];
  /** Attach pacing (the panel and the `crowd` command edit it). */
  readonly attach: AttachTuning;
  /** Characters made, removed, deferred by the budget, and the attach timers (debug). */
  readonly stats = {
    made: 0,
    removed: 0,
    deferred: 0,
    syncMs: 0,
    maxSyncMs: 0,
    composeMs: 0,
    makeMs: 0,
    primed: 0,
    primeBatches: 0,
    primeMs: 0,
    capSwaps: 0,
    rangeDrops: 0,
  };
  private readonly now: () => number;
  private readonly pacer: FramePacer;
  private readonly needy: NpcAgent[] = [];
  private readonly needyScore: number[] = [];
  private readonly needyIdx: number[] = [];
  /** Kinds already compiled, kinds waiting for a stand-in, the batch in flight. */
  private readonly primed = new Set<string>();
  private readonly primeQueue = new Map<string, PrimeJob>();
  private batch: PrimeBatch | null = null;
  private readonly waiters: Waiter[] = [];
  /** Frames since the last man was made or a batch ended (first draws settle). */
  private quietFrames = 0;
  private lastNeedy = 0;
  /** Men whose pack is still arriving whole (E-next); they are not waited for. */
  private lastHeld = 0;
  /** Men left as capsules by the dressed-man cap (E-14). */
  private lastCapped = 0;
  /** The farthest dressed man from the focus, cached for the frame (`farStale` after any change). */
  private farStale = true;
  private farId = '';
  private farDist = -1;

  constructor(private readonly o: DressedOptions) {
    this.attach = { ...ATTACH_DEFAULTS, ...o.attach };
    this.now = o.now ?? (() => performance.now());
    this.pacer = new FramePacer(this.attach);
  }

  /** Dressable men still waiting for their turn (debug, `whenReady`). */
  get queued(): number {
    return this.lastNeedy;
  }

  /** Frames the pacer skipped for a long previous frame (debug). */
  get skippedFrames(): number {
    return this.pacer.skippedTotal;
  }

  /**
   * Resolves when every man who can be dressed is: files in, shaders compiled, all made and
   * their first frames drawn. A mission's loading screen awaits it (through
   * `NpcSystem.whenReady()`); while it waits the frame budget is the generous one and no
   * frame is skipped. Gives up after `timeoutMs` (default 20 s) so a loading screen never
   * hangs on a file that will not come; `timedOut` says so. Needs the frame loop running.
   */
  whenReady(options: { timeoutMs?: number } = {}): Promise<CrowdReady> {
    return new Promise((resolve) => {
      const w: Waiter = { resolve, timer: null };
      const ms = options.timeoutMs ?? 20_000;
      if (ms > 0 && Number.isFinite(ms)) w.timer = setTimeout(() => this.release(w, true), ms);
      this.waiters.push(w);
    });
  }

  private release(w: Waiter, timedOut: boolean): void {
    const i = this.waiters.indexOf(w);
    if (i < 0) return;
    this.waiters.splice(i, 1);
    if (w.timer !== null) clearTimeout(w.timer);
    w.resolve({ dressed: this.slots.size, waiting: this.lastNeedy, timedOut });
  }

  /** No dressable man is waiting, no shader batch is running, first draws are done. */
  private idle(): boolean {
    return (
      this.lastNeedy === 0 &&
      this.batch === null &&
      this.primeQueue.size === 0 &&
      this.o.dresser.pending === 0 &&
      this.quietFrames >= this.attach.settleFrames &&
      (this.o.warmIdle?.() ?? true)
    );
  }

  /** True when this agent is drawn as a dressed member (the capsule is skipped). */
  has(id: string): boolean {
    return this.enabled && this.slots.has(id);
  }

  /** The animated character of an agent (speech and pair hooks), if dressed. */
  character(id: string): AnimatedCharacter | null {
    return this.slots.get(id)?.ch ?? null;
  }

  get count(): number {
    return this.slots.size;
  }

  get budget(): CrowdBudget {
    return this.o.budget;
  }

  /** Entries every man of the mission can wear (later waves too), primed during the load. */
  private readonly allKinds: Array<{ entry: PoolEntry; character: string }> = [];

  /** Registers the looks the mission can ever show; the load warm-up primes every one of them. */
  primeKinds(entries: Iterable<PoolEntry>): void {
    for (const entry of entries) this.allKinds.push({ entry, character: entry.id.split('/')[0]! });
  }

  /** Queues a hidden stand-in for each registered kind not yet primed (loading screen only). */
  private queueAllKinds(world: NpcWorld, focus: { x: number; z: number }): void {
    if (this.allKinds.length === 0 || !this.primeWanted()) return;
    const at = world.agents[0]?.st;
    const x = at?.x ?? focus.x;
    const y = at?.y ?? 0;
    const z = at?.z ?? focus.z;
    for (let i = this.allKinds.length - 1; i >= 0; i--) {
      const { entry, character } = this.allKinds[i]!;
      const kind = this.kindOf(entry, character);
      if (this.primed.has(kind) || this.inBatch(kind)) {
        this.allKinds.splice(i, 1);
        continue;
      }
      if (this.primeQueue.has(kind)) continue;
      const status = this.o.dresser.status(entry, character);
      if (status === 'failed' || status === 'none') {
        this.allKinds.splice(i, 1);
        continue;
      }
      if (status !== 'ready') continue;
      const asset = this.o.dresser.request(entry, character);
      if (asset) this.primeQueue.set(kind, { asset, x, y, z });
    }
  }

  /** Called every frame from the NPC view before it draws its capsules. */
  sync(world: NpcWorld, alpha: number, focus: { x: number; z: number; heading?: number }): void {
    this.alpha = alpha;
    if (!this.enabled) {
      if (this.slots.size > 0) this.clear();
      this.lastNeedy = 0;
      if (this.waiters.length > 0) for (const w of [...this.waiters]) this.release(w, false);
      return;
    }
    const t0 = this.now();
    const frame = this.pacer.begin(t0, this.waiters.length > 0);
    // 1. Who has a slot, who is dropped, who still needs one (queued, nearest first).
    const needy = this.needy;
    needy.length = 0;
    const seen = new Set<string>();
    for (const a of world.agents) {
      if (a.mounted) continue;
      let slot = this.slots.get(a.id);
      if (slot && slot.agent !== a) {
        // The world rebuilt this man (stage change, restore): dress the new agent.
        this.drop(a.id, slot);
        slot = undefined;
      }
      if (slot) seen.add(a.id);
      else needy.push(a);
    }
    for (const [id, slot] of this.slots) if (!seen.has(id)) this.drop(id, slot);
    // Past the dress range a man is a capsule again (and not dressed while he stays out there).
    const range = this.o.budget.dressRange ?? Number.POSITIVE_INFINITY;
    if (Number.isFinite(range)) {
      const out = range * RANGE_HYSTERESIS;
      for (const [id, slot] of this.slots) {
        const st = slot.agent.st;
        if (Math.hypot(st.x - focus.x, st.z - focus.z) > out) {
          this.drop(id, slot);
          this.stats.rangeDrops++;
        }
      }
    }
    // A cap lowered at run time (the panel, a preset change) sheds the farthest men at once.
    const cap = this.o.budget.crowd ?? Number.POSITIVE_INFINITY;
    this.farStale = true;
    while (this.slots.size > cap && this.slots.size > 0) {
      this.farthest(focus);
      const far = this.slots.get(this.farId);
      if (!far) break;
      this.drop(this.farId, far);
      this.stats.capSwaps++;
    }
    // 2. Make them under the budget; kinds not yet compiled wait for their stand-in.
    let made = 0;
    let waiting = 0;
    let held = 0;
    let capped = 0;
    this.farStale = true;
    if (needy.length > 0) {
      this.rank(needy, focus);
      let worked = 0;
      let stop = frame.skip;
      for (const k of this.needyIdx) {
        const a = needy[k]!;
        if (Number.isFinite(range) && Math.hypot(a.st.x - focus.x, a.st.z - focus.z) > range)
          continue; // too far to be worth dressing: stays a capsule
        const entry = this.o.looks.forAgent(a);
        if (!entry) continue; // no pool: a capsule for good
        const status = this.o.dresser.status(entry, a.character);
        if (status === 'failed' || status === 'none') continue; // ADR 0012: a capsule for good
        if (status === 'deferred') {
          held++; // its pack is still coming whole; the muster does not wait for it
          continue;
        }
        // Perf: no more dressed men than the preset allows (Low 60). A man beyond the cap stays a
        // capsule unless he is clearly nearer than the farthest dressed man (the muster ignores him).
        const full = this.slots.size >= cap;
        if (full && !this.nearerThanFarthest(a, focus)) {
          capped++;
          continue;
        }
        waiting++;
        if (status === 'loading' || stop) continue;
        const overBudget = worked > 0 && this.now() - t0 >= frame.budgetMs;
        if (overBudget || made >= this.attach.maxPerFrame) {
          this.stats.deferred++;
          stop = true;
          continue;
        }
        const kind = this.kindOf(entry, a.character);
        if (this.primeWanted() && !this.primed.has(kind)) {
          // Show nobody of this kind until a hidden stand-in has had its shaders compiled.
          if (!this.primeQueue.has(kind) && !this.inBatch(kind)) {
            const asset = this.timed('composeMs', () => this.o.dresser.request(entry, a.character));
            worked++;
            if (asset) this.primeQueue.set(kind, { asset, x: a.st.x, y: a.st.y, z: a.st.z });
          }
          continue;
        }
        const asset = this.timed('composeMs', () => this.o.dresser.request(entry, a.character));
        if (!asset) continue;
        if (full && !this.evictFarthestFor(a, focus)) {
          capped++;
          waiting--;
          continue;
        }
        this.timed('makeMs', () => this.make(a, asset));
        worked++;
        made++;
        waiting--;
      }
    }
    this.lastNeedy = waiting;
    this.lastHeld = held;
    this.lastCapped = capped;
    this.queueAllKinds(world, focus);
    this.pumpPrime(t0, frame.budgetMs);
    if (made > 0) this.o.onMade?.();
    this.quietFrames = made > 0 || this.batch !== null ? 0 : this.quietFrames + 1;
    this.govern(focus);
    this.stats.syncMs = this.now() - t0;
    if (this.stats.syncMs > this.stats.maxSyncMs) this.stats.maxSyncMs = this.stats.syncMs;
    if (this.waiters.length > 0 && this.idle())
      for (const w of [...this.waiters]) this.release(w, false);
  }

  private timed<T>(key: 'composeMs' | 'makeMs', fn: () => T): T {
    const t = this.now();
    const out = fn();
    this.stats[key] += this.now() - t;
    return out;
  }

  /**
   * The shader warm-up is a loading-screen step: it runs while something awaits `whenReady()`.
   * Measured on an Intel UHD 620 it compiles every LOD of every kind (about 12 hidden stand-ins,
   * 3 to 5 s of GPU-thread stalls), which is the right trade behind a loading screen and the
   * wrong one in play, where men are made at once under the time budget and build shaders
   * lazily (E-12b keeps those builds off the frame). Also off when no `compile` hook is given.
   */
  private primeWanted(): boolean {
    return this.o.compile !== undefined && this.attach.prime && this.waiters.length > 0;
  }

  /** The unit of shader sharing: men of one kind use the same materials and meshes. */
  private kindOf(entry: PoolEntry, pool: string): string {
    return `${pool}|${entry.head}|${entry.outfit}`;
  }

  private inBatch(kind: string): boolean {
    return this.batch?.kinds.includes(kind) ?? false;
  }

  /** Sorts `needyIdx` by `attachScore` (nearest in front first). */
  private rank(needy: NpcAgent[], focus: { x: number; z: number; heading?: number }): void {
    const idx = this.needyIdx;
    const score = this.needyScore;
    idx.length = needy.length;
    score.length = needy.length;
    for (let i = 0; i < needy.length; i++) {
      const st = needy[i]!.st;
      idx[i] = i;
      score[i] = attachScore(
        st.x - focus.x,
        st.z - focus.z,
        focus.heading,
        this.attach.behindFactor,
      );
    }
    idx.sort((a, b) => score[a]! - score[b]! || a - b);
  }

  /**
   * Shader warm-up of new kinds: builds one hidden stand-in per queued kind (under the budget,
   * a few a frame), then runs one scene compile for the batch and, when it settles, removes
   * the stand-ins and lets the men of those kinds through. One batch at a time.
   */
  private pumpPrime(t0: number, budgetMs: number): void {
    const compile = this.o.compile;
    if (!compile) return;
    if (this.batch === null && this.primeQueue.size > 0)
      this.batch = { kinds: [], chars: [], started: false };
    const batch = this.batch;
    if (!batch || batch.started) return;
    for (const [kind, job] of this.primeQueue) {
      if (batch.chars.length >= MAX_PRIME_KINDS) break;
      if (batch.chars.length > 0 && this.now() - t0 >= budgetMs) return; // the rest next frame
      const ch = new AnimatedCharacter(job.asset, { footIk: false, lod: 3 });
      // Every LOD a crowd man can show (never LOD0), so none builds its shader mid-game.
      ch.showAllLods();
      for (const p of ch.parts) p.mesh.visible = p.lod >= 1;
      ch.root.position.set(job.x, job.y - PRIME_DEPTH, job.z);
      this.o.scene.add(ch.root);
      batch.chars.push(ch);
      batch.kinds.push(kind);
      this.primeQueue.delete(kind);
    }
    batch.started = true;
    const started = this.now();
    this.stats.primeBatches++;
    void compile()
      .catch((error: unknown) => log.warn('crowd shader warm-up failed', error))
      .then(() => {
        this.stats.primeMs += this.now() - started;
        for (const ch of batch.chars) {
          for (const p of ch.parts) p.mesh.skeleton.dispose();
          ch.dispose();
        }
        for (const kind of batch.kinds) this.primed.add(kind);
        this.stats.primed += batch.kinds.length;
        if (this.batch === batch) this.batch = null;
      });
  }

  /** Finds the farthest dressed man from `focus` (cached until a man is made or dropped). */
  private farthest(focus: { x: number; z: number }): number {
    if (this.farStale) {
      this.farStale = false;
      this.farId = '';
      this.farDist = -1;
      for (const [id, s] of this.slots) {
        const d = Math.hypot(s.agent.st.x - focus.x, s.agent.st.z - focus.z);
        if (d > this.farDist) {
          this.farDist = d;
          this.farId = id;
        }
      }
    }
    return this.farDist;
  }

  /** True when `a` is nearer than the farthest dressed man by more than the swap margin. */
  private nearerThanFarthest(a: NpcAgent, focus: { x: number; z: number }): boolean {
    const d = Math.hypot(a.st.x - focus.x, a.st.z - focus.z);
    return d + CAP_SWAP_MARGIN < this.farthest(focus);
  }

  /** Drops the farthest dressed man to make room for `a`, when `a` is clearly nearer. */
  private evictFarthestFor(a: NpcAgent, focus: { x: number; z: number }): boolean {
    if (!this.nearerThanFarthest(a, focus)) return false;
    const slot = this.slots.get(this.farId);
    if (!slot) return false;
    this.drop(this.farId, slot);
    this.stats.capSwaps++;
    return true;
  }

  private make(a: NpcAgent, asset: CharacterAsset): Slot {
    const ch = new AnimatedCharacter(asset, { footIk: false, lod: 3, heading: a.st.heading });
    ch.farPart = (part) => !FACE_PARTS.has(part) && farTrimKeeps(part, ch.lod);
    ch.snap(a.st.heading, a.st.crouch ? 'crouch' : 'stand');
    const place: Placement = { x: a.st.x, y: a.st.y, z: a.st.z };
    ch.root.position.set(place.x, place.y, place.z);
    this.o.scene.add(ch.root);
    const slot: Slot = {
      agent: a,
      ch,
      place,
      remove: () => undefined,
      fallSign: hashSign(a.id),
      distance: 0,
      floor: 0,
      pose: null,
      spawnLying: a.behavior === COLLAPSE_BEHAVIOR,
      // What has happened already: a man dressed late does not flinch for it.
      seenHits: (a.st.hits ?? 0) + (a.st.flinch ?? 0),
    };
    slot.remove = this.o.anim.add(ch, (c) => this.drive(slot, c));
    this.slots.set(a.id, slot);
    this.farStale = true;
    this.stats.made++;
    return slot;
  }

  private drop(id: string, slot: Slot): void {
    this.farStale = true;
    slot.remove();
    slot.ch.dispose();
    this.slots.delete(id);
    this.stats.removed++;
  }

  private clear(): void {
    for (const [id, slot] of this.slots) this.drop(id, slot);
  }

  /** Writes one man's animation parameters and returns where his feet are this frame. */
  private drive(slot: Slot, ch: AnimatedCharacter): Placement {
    const a = slot.agent;
    const st = a.st;
    const k = this.alpha;
    const p = ch.params;
    const place = slot.place;
    place.x = a.px + (st.x - a.px) * k;
    place.y = a.py + (st.y - a.py) * k;
    place.z = a.pz + (st.z - a.pz) * k;
    const fallen = st.dead || st.down;
    this.syncPose(slot, ch, !fallen && a.behavior === COLLAPSE_BEHAVIOR);
    const vx = (st.x - a.px) / FIXED_DT;
    const vz = (st.z - a.pz) / FIXED_DT;
    p.speed = fallen ? 0 : Math.hypot(vx, vz);
    p.vx = fallen ? 0 : vx;
    p.vz = fallen ? 0 : vz;
    p.stance = st.crouch ? 'crouch' : 'stand';
    p.heading = a.pheading + angleDiff(st.heading, a.pheading) * k;
    p.grounded = true;
    // Tip over about the feet, or lean through a butt stroke (model faces +Z, pivot at the feet).
    let pitch = 0;
    if (fallen) {
      const f = Math.min(1, Math.max(0, st.fall));
      pitch = slot.fallSign * f * f * (Math.PI / 2) * 0.97;
    } else if (st.drill === 'butt' || st.drill === 'stagger')
      pitch = meleeLean(st.drill, st.drillT);
    else if (isGunAction(st.drill)) pitch = gunLean(st.drill, st.drillT);
    ch.model.rotation.x = pitch;
    // The gun crew's arms (render/anim/gun-work.ts): the action and its clock, nothing for any other man.
    ch.workAction = !fallen && isGunAction(st.drill) ? st.drill : null;
    ch.workT = st.drillT;
    // A hit taken on his feet: flinch away from the blow's side (a stable pick per hit).
    const hits = (st.hits ?? 0) + (st.flinch ?? 0);
    if (hits !== slot.seenHits) {
      slot.seenHits = hits;
      if (!fallen) ch.life?.flinch(hits & 1 ? slot.fallSign : -slot.fallSign);
    }
    // A man with a firearm shows his piece: carried, presented, or being loaded.
    if (a.armed && a.firearm !== null && !fallen && !a.mounted && a.pose !== 'unarmed') {
      const h = ch.hold ?? ch.equipMusket();
      if (h) {
        const drill = a.pose ?? st.drill;
        h.mode =
          drill === 'present' || drill === 'fire'
            ? 'present'
            : drill === 'reload'
              ? 'reload'
              : 'carry';
        h.shots = st.shots;
      }
    } else if (ch.hold) ch.hold.mode = null;
    return place;
  }

  /** E-31: puts the man into the heat-collapse pose while his behavior asks for it, and out again. */
  private syncPose(slot: Slot, ch: AnimatedCharacter, want: boolean): void {
    if (want) {
      if (slot.pose) return;
      const set = this.o.poses?.() ?? null;
      if (set) slot.pose = collapseHeat(ch, set, false, slot.spawnLying);
    } else {
      slot.spawnLying = false;
      if (!slot.pose) return;
      if (ch.activeOverride === slot.pose) ch.setOverride(null);
      slot.pose = null;
    }
  }

  /** Budget: nearest `fullRig` unrestricted, next `midLod` at LOD2 or coarser, the rest LOD3. */
  private govern(focus: { x: number; z: number }): void {
    const order = this.order;
    order.length = 0;
    for (const s of this.slots.values()) order.push(s);
    const n = order.length;
    this.dist.length = n;
    this.floors.length = n;
    for (let i = 0; i < n; i++) {
      const s = order[i]!;
      const st = s.agent.st;
      this.dist[i] = Math.hypot(st.x - focus.x, st.z - focus.z);
      s.distance = this.dist[i]!;
    }
    if (this.governor) assignLodFloors(this.dist, this.o.budget, this.floors, this.scratch);
    else this.floors.fill(0);
    // Shadow casters: the nearest `shadows` men (rank 0 = nearest).
    const shadows = this.governor ? this.o.budget.shadows : Number.POSITIVE_INFINITY;
    for (let i = 0; i < n; i++) {
      order[i]!.floor = this.floors[i]!;
      order[i]!.ch.lodFloor = this.floors[i]!;
    }
    if (Number.isFinite(shadows)) {
      this.byDistance.length = n;
      for (let i = 0; i < n; i++) this.byDistance[i] = i;
      this.byDistance.sort((a, b) => this.dist[a]! - this.dist[b]! || a - b);
      for (let r = 0; r < n; r++) order[this.byDistance[r]!]!.ch.shadowAllowed = r < shadows;
    } else for (let i = 0; i < n; i++) order[i]!.ch.shadowAllowed = true;
  }

  /** Debug: the meshes of the first dressed man at each LOD (name, material, triangles, shown). */
  partsDump(): Array<Record<string, unknown>> {
    const all = [...this.slots.values()].flatMap((sl) => sl.ch.parts);
    return all.map((p) => ({
      big: (() => {
        const a = p.mesh.geometry.getAttribute('position');
        let m = 0;
        for (let i = 0; i < a.count; i++)
          m = Math.max(m, Math.abs(a.getX(i)), Math.abs(a.getY(i)), Math.abs(a.getZ(i)));
        return m;
      })(),
      name: p.mesh.name,
      lod: p.lod,
      shown: p.mesh.visible,
      material: (p.mesh.material as { name?: string }).name ?? '',
      maps: Object.entries(p.mesh.material as unknown as Record<string, unknown>)
        .filter(([k, v]) => (k === 'map' || k.endsWith('Map')) && v)
        .map(
          ([k, v]) =>
            `${k}:${(v as { uuid?: string }).uuid?.slice(0, 4)}:${(v as { image?: { width?: number; constructor?: { name?: string } } }).image?.constructor?.name}:${(v as { image?: { width?: number } }).image?.width}:${(v as { isCompressedTexture?: boolean }).isCompressedTexture ? 'C' : 'R'}`,
        )
        .join(','),
      color: (p.mesh.material as { color?: { getHexString(): string } }).color?.getHexString(),
      scalars: Object.entries(p.mesh.material as unknown as Record<string, unknown>)
        .filter(([, v]) => typeof v === 'number')
        .map(([k, v]) => `${k}=${String(v)}`)
        .filter((x) => /rough|metal|sheen|normalScale|aoMapI|envMapI|side|opacity/i.test(x))
        .join(' '),
      posNorm: (() => {
        const a = p.mesh.geometry.getAttribute('position');
        let lo = 9;
        let hi = -9;
        for (let i = 0; i < a.count; i++) {
          lo = Math.min(lo, a.getY(i));
          hi = Math.max(hi, a.getY(i));
        }
        const e = p.mesh.skeleton.boneInverses[0]!.elements;
        return `${a.normalized} y=${lo.toFixed(2)}..${hi.toFixed(2)} inv0=${e[0]!.toFixed(3)},${e[5]!.toFixed(3)},${e[13]!.toFixed(3)} bones=${p.mesh.skeleton.bones[0]!.name} par=${p.mesh.parent?.name}:${p.mesh.parent?.scale.y}`;
      })(),
      attrs: Object.entries(p.mesh.geometry.attributes)
        .map(([k, a]) => `${k}${a.itemSize}${a.array.constructor.name[0]}`)
        .join(','),
      type: (p.mesh.material as { type?: string }).type,
      transparent: (p.mesh.material as { transparent?: boolean }).transparent,
      tris: Math.round(
        (p.mesh.geometry.index?.count ?? p.mesh.geometry.getAttribute('position').count) / 3,
      ),
    }));
  }

  /** For the panel and `state()`. */
  view(): Record<string, unknown> {
    const lods = [0, 0, 0, 0];
    let draws = 0;
    for (const s of this.slots.values()) {
      lods[s.ch.lod] = (lods[s.ch.lod] ?? 0) + 1;
      if (s.ch.root.visible) draws += s.ch.drawCalls();
    }
    return {
      enabled: this.enabled,
      dressed: this.slots.size,
      collapsed: [...this.slots.values()].filter((s) => s.pose !== null).length,
      lods,
      draws,
      tiers: floorCounts(this.floors),
      budget: { ...this.o.budget },
      governor: this.governor,
      queued: this.lastNeedy,
      held: this.lastHeld,
      capped: this.lastCapped,
      cap: this.o.budget.crowd ?? null,
      priming: this.batch !== null || this.primeQueue.size > 0,
      ready: this.idle(),
      waiters: this.waiters.length,
      skippedFrames: this.pacer.skippedTotal,
      attach: { ...this.attach },
      ...this.stats,
      files: { ...this.o.dresser.stats, pending: this.o.dresser.pending },
    };
  }

  dispose(): void {
    this.clear();
    if (this.batch) {
      for (const ch of this.batch.chars) {
        for (const p of ch.parts) p.mesh.skeleton.dispose();
        ch.dispose();
      }
      this.batch.chars.length = 0;
    }
    this.primeQueue.clear();
    for (const w of [...this.waiters]) this.release(w, true);
    this.o.dresser.dispose();
    for (const off of this.onDispose.splice(0)) off();
  }
}
