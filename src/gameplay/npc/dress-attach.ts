/**
 * Attaches a dressed crowd to a mission's NPC view (E-11c). Its own lazy chunk: the pool
 * loading and composing code reaches the player only in a scene that has an animation system
 * and a mission whose characters have pools. Returns null (the capsules stay) when the packs
 * hold no manifest for any character in the mission or a manifest fails validation.
 *
 * Adds the "NPC crowd" debug panel, the `crowd` state section and the `crowd` command:
 *   crowd                      the view (same as state().sections.crowd)
 *   crowd, 'enabled', bool     dressing on / off (off: everyone is a capsule)
 *   crowd, 'governor', bool    the LOD and shadow budget on / off
 *   crowd, 'budget', {fullRig, midLod, shadows}  change the budget
 *   crowd, 'looks'             who wears what, per group and actor
 *   crowd, 'attach'            the attach pacing (budgetMs, drainBudgetMs, maxPerFrame, ...)
 *   crowd, 'attach', {..}      change it
 *   crowd, 'ready'             a promise: resolves when every dressable man is dressed (E-11d)
 */
import type { QualityPreset } from '../../core/presets';
import type { Engine } from '../../core/engine';
import type { TierId } from '../../core/assets/pack-format';
import { getPackLoader, type PackLoader } from '../../core/assets/pack-loader';
import { log } from '../../core/log';
import type { AnimSystem } from '../../render/anim/anim-system';
import type { AnimSet, CharacterAsset } from '../../render/anim/assets';
import { loadPoseSet } from '../../render/anim/pose-clips';
import type { MissionDef } from '../../missions/schema';
import type { WebGPURenderer, Scene } from 'three/webgpu';
import { LookBook, poolManifestPaths } from './looks';
import { crowdCapFor, dressRangeFor, shadowBudgetFor } from './crowd-tiers';
import { DressedCrowd } from './npc-dressed';
import type { NpcView } from './npc-view';
import { PoolDresser } from './pool-dress';
import { validatePoolManifest, type PoolManifest } from './pool-source';

/** What a scene gives the NPCs so they can be dressed. */
export interface DressContext {
  engine: Engine;
  scene: Scene;
  renderer: WebGPURenderer | null;
  anim: AnimSystem;
  /** The loaded base character (supplies the animation set and the LOD2 / LOD3 face parts). */
  base: CharacterAsset;
  preset: Pick<QualityPreset, 'id' | 'npcs'>;
  /** Texture tier for heads and fabric. */
  tier: TierId;
  packs?: PackLoader;
  /** E-30: loads another base character for pools built on it (`hero_f`), null when unavailable. */
  loadBase?: (character: string) => Promise<CharacterAsset | null>;
  /**
   * Asks the renderer to build the shaders (main and shadow pass) of what was just added to
   * the scene, `RenderSystem.compile()`. Optional: without it men appear as their shaders
   * build on the first frames that draw them (still no stall, E-12b).
   */
  compile?: () => Promise<void>;
}

/** Quiet time after the last man was made before the shader warm-up runs, ms. */
const COMPILE_DEBOUNCE_MS = 150;

/**
 * Coalesces "men were added" into one `compile()` at a time: men are made a few per frame,
 * and a run per batch would walk the whole scene again and again.
 */
export function compileScheduler(compile: () => Promise<void>): {
  poke(): void;
  dispose(): void;
  readonly runs: number;
  /** Nothing queued and nothing running (E-11d: `whenReady` waits for it). */
  readonly idle: boolean;
} {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running = false;
  let dirty = false;
  let runs = 0;
  let disposed = false;
  const fire = (): void => {
    timer = null;
    if (disposed) return;
    if (running) {
      dirty = true;
      return;
    }
    running = true;
    runs++;
    void compile()
      .catch((error) => log.warn('crowd shader warm-up failed', error))
      .finally(() => {
        running = false;
        if (dirty && !disposed) {
          dirty = false;
          timer = setTimeout(fire, COMPILE_DEBOUNCE_MS);
        }
      });
  };
  return {
    poke() {
      if (disposed) return;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(fire, COMPILE_DEBOUNCE_MS);
    },
    dispose() {
      disposed = true;
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
    get runs() {
      return runs;
    },
    get idle() {
      return timer === null && !running && !dirty;
    },
  };
}

/** Loads the pool manifests the mission's characters use (those the packs hold and that validate). */
export async function loadManifests(
  def: MissionDef,
  packs: PackLoader,
): Promise<Map<string, PoolManifest>> {
  const out = new Map<string, PoolManifest>();
  await Promise.all(
    [...poolManifestPaths(def, (p) => packs.has(p))].map(async ([id, path]) => {
      const pack = packs.packFor(path);
      if (!pack) return;
      try {
        const m = await packs.json<PoolManifest>(pack, path);
        const problems = validatePoolManifest(m);
        if (problems.length > 0) log.warn(`pool ${id}: ${problems.slice(0, 3).join('; ')}`);
        else out.set(id, m);
      } catch (error) {
        log.warn(`pool ${id} unavailable`, error);
      }
    }),
  );
  return out;
}

export async function attachDressed(
  view: NpcView,
  def: MissionDef,
  ctx: DressContext,
): Promise<DressedCrowd | null> {
  const packs = ctx.packs ?? getPackLoader();
  const manifests = await loadManifests(def, packs);
  if (manifests.size === 0) return null;
  const looks = new LookBook(def, manifests);
  const dresser = new PoolDresser({
    renderer: ctx.renderer,
    packs,
    tier: ctx.tier,
    base: ctx.base,
    loadBase: ctx.loadBase,
    manifests,
  });
  // E-31: the pose clips (117 KB) are fetched the first time a man is ordered to collapse.
  let poseSet: AnimSet | null = null;
  let poseAsked = false;
  const poses = (): AnimSet | null => {
    if (!poseAsked && ctx.renderer) {
      poseAsked = true;
      void loadPoseSet(ctx.renderer, packs).then((set) => (poseSet = set));
    }
    return poseSet;
  };
  const warm = ctx.compile ? compileScheduler(ctx.compile) : null;
  const crowd = new DressedCrowd({
    poses,
    onMade: warm ? () => warm.poke() : undefined,
    warmIdle: warm ? () => warm.idle : undefined,
    compile: ctx.compile,
    scene: ctx.scene,
    anim: ctx.anim,
    dresser,
    looks,
    budget: {
      fullRig: ctx.preset.npcs.fullRig,
      midLod: ctx.preset.npcs.midLod,
      shadows: shadowBudgetFor(ctx.preset.id),
      crowd: crowdCapFor(ctx.preset.id, ctx.preset.npcs.crowd),
      dressRange: dressRangeFor(ctx.preset.id),
    },
  });
  // Start every head and the outfit loading now; men are dressed as their files arrive.
  for (const entry of looks.allEntries()) dresser.preload(entry, entry.id.split('/')[0]!);
  crowd.primeKinds(looks.allEntries());
  const e = ctx.engine;
  if (warm) crowd.onDispose.push(() => warm.dispose());
  crowd.onDispose.push(
    e.addStateSection('crowd', () => crowd.view()),
    e.addCommand('crowd', (op, value) => {
      switch (op) {
        case undefined:
        case 'state':
          return crowd.view();
        case 'enabled':
          crowd.enabled = Boolean(value);
          return crowd.view();
        case 'budget': {
          // crowd, 'budget', { fullRig?, midLod?, shadows? } (tests, tuning)
          const b = (value ?? {}) as Partial<typeof crowd.budget>;
          Object.assign(crowd.budget, b);
          return crowd.view();
        }
        case 'governor':
          crowd.governor = Boolean(value);
          return crowd.view();
        case 'parts':
          return crowd.partsDump();
        case 'looks':
          return looks.describe();
        case 'attach': {
          if (value && typeof value === 'object') Object.assign(crowd.attach, value);
          return { ...crowd.attach };
        }
        case 'ready':
          return crowd.whenReady(
            typeof value === 'number' ? { timeoutMs: value } : (value as { timeoutMs?: number }),
          );
        default:
          throw new Error(`crowd: unknown op ${String(op)}`);
      }
    }),
    e.debug.register('NPC crowd', (ui) => {
      ui.number('dressed men', () => crowd.count);
      ui.number('collapsed (heat)', () => crowd.view().collapsed as number);
      ui.text('LODs 0/1/2/3', () => (crowd.view().lods as number[]).join(' / '));
      ui.number('draw calls (dressed)', () => crowd.view().draws as number);
      ui.text('tiers full / mid / far', () => {
        const t = crowd.view().tiers as { full: number; mid: number; far: number };
        return `${t.full} / ${t.mid} / ${t.far}`;
      });
      ui.number(
        'budget: full rig',
        () => crowd.budget.fullRig,
        (v) => (crowd.budget.fullRig = Math.max(0, Math.round(v))),
        { min: 0, max: 300, step: 1 },
      );
      ui.number(
        'budget: mid LOD',
        () => crowd.budget.midLod,
        (v) => (crowd.budget.midLod = Math.max(0, Math.round(v))),
        { min: 0, max: 400, step: 1 },
      );
      ui.number(
        'budget: dressed men (cap)',
        () => crowd.budget.crowd ?? 0,
        (v) => (crowd.budget.crowd = Math.max(1, Math.round(v))),
        { min: 1, max: 400, step: 1 },
      );
      ui.number(
        'budget: shadow casters',
        () => crowd.budget.shadows,
        (v) => (crowd.budget.shadows = Math.max(0, Math.round(v))),
        { min: 0, max: 300, step: 1 },
      );
      ui.toggle(
        'LOD governor',
        () => crowd.governor,
        (v) => (crowd.governor = v),
      );
      ui.toggle(
        'dressing',
        () => crowd.enabled,
        (v) => (crowd.enabled = v),
      );
      ui.text('files requested / in / failed', () => {
        const f = crowd.view().files as { requested: number; loaded: number; failed: number };
        return `${f.requested} / ${f.loaded} / ${f.failed}`;
      });
      ui.text('shader warm-ups run', () => String(warm?.runs ?? 'off'));
      ui.text('queued / held / capped / priming / ready', () => {
        const v = crowd.view() as {
          queued: number;
          held: number;
          capped: number;
          priming: boolean;
          ready: boolean;
        };
        return `${v.queued} / ${v.held} / ${v.capped} / ${v.priming ? 'yes' : 'no'} / ${v.ready ? 'yes' : 'no'}`;
      });
      ui.number(
        'attach: budget ms (play)',
        () => crowd.attach.budgetMs,
        (v) => (crowd.attach.budgetMs = Math.max(0.5, v)),
        { min: 0.5, max: 33, step: 0.5 },
      );
      ui.number(
        'attach: budget ms (loading)',
        () => crowd.attach.drainBudgetMs,
        (v) => (crowd.attach.drainBudgetMs = Math.max(0.5, v)),
        { min: 0.5, max: 100, step: 0.5 },
      );
      ui.number(
        'attach: max men a frame',
        () => crowd.attach.maxPerFrame,
        (v) => (crowd.attach.maxPerFrame = Math.max(1, Math.round(v))),
        { min: 1, max: 40, step: 1 },
      );
      ui.toggle(
        'attach: compile new kinds first',
        () => crowd.attach.prime,
        (v) => (crowd.attach.prime = v),
      );
      ui.text('shader batches / kinds / ms', () => {
        const s = crowd.view() as { primeBatches: number; primed: number; primeMs: number };
        return `${s.primeBatches} / ${s.primed} / ${Math.round(s.primeMs)}`;
      });
      ui.text('frames skipped (long frame)', () => String(crowd.skippedFrames));
      ui.text('made / removed / deferred', () => {
        const s = crowd.view() as { made: number; removed: number; deferred: number };
        return `${s.made} / ${s.removed} / ${s.deferred}`;
      });
    }),
  );
  view.setCrowd(crowd);
  return crowd;
}
