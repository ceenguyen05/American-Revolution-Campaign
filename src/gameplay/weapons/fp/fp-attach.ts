/**
 * First-person arms attach (E-23): loads the ART-09 arms, gun and drill clips from the packs,
 * puts the view on the camera, hands the muzzle flash to the gun and switches the placeholder
 * musket off. Lazy: the test scene imports this on demand, nothing is in the main chunk.
 *
 *   const fp = await attachFirstPerson(engine, render, musket, visuals, { preset });
 *
 * Without the packs' `fp/` files (a thin build) it returns null and the placeholder stays.
 * `?fp=0` (test scene) never loads it; `&fpdepth=0` turns the own depth range off.
 *
 * Debug: panel "First-person arms"; `__game.command('fp', 'state' | 'depth', on | 'item', id |
 * 'outfit', id | 'motion', 0..1 | 'bayonet', on | 'thrust' | 'wall', metres)`; `state().sections.fp`.
 */
import type { Engine } from '../../../core/engine';
import { tierForSize } from '../../../core/assets/pack-format';
import { getPackLoader, type PackLoader } from '../../../core/assets/pack-loader';
import { log } from '../../../core/log';
import type { QualityPreset } from '../../../core/presets';
import type { RenderSystem } from '../../../render/render-system';
import type { PlayerMusketVisuals } from '../musket-view';
import type { PlayerMusket } from '../player-musket';
import { FP_CLIPS_PATH, FP_MANIFEST_PATH, armsForOutfit, variantForItem } from './fp-contract';
import { FpView, packAssets, type FpAssets, type FpSkin } from './fp-view';
import { FpWallProbe } from './fp-wall-probe';

export interface FpAttachOptions {
  preset: QualityPreset;
  packs?: PackLoader;
  /** Role outfit when the musket has none yet (test scene `&outfit=`). */
  outfit?: string | null;
  /** Own depth range for the view-model (default on). */
  ownDepth?: boolean;
  /** Compile the shaders before the arms show (default true; needs a renderer). */
  warm?: boolean;
  /** The head-bob setting, read each frame: off tones the view-model motion to 0.4. */
  headBob?: () => boolean;
  /** Test seams. */
  assets?: FpAssets;
  skin?: FpSkin | null;
}

export interface FpHandle {
  readonly view: FpView;
  dispose(): void;
}

/** Longest the shader warm-up may hold the arms back, ms (a compile can hang). */
const WARM_TIMEOUT_MS = 8000;

function withTimeout(p: Promise<void>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    p.then(
      () => {
        clearTimeout(t);
        resolve();
      },
      () => {
        clearTimeout(t);
        resolve();
      },
    );
  });
}

const handles = new WeakMap<object, FpHandle>();

export async function attachFirstPerson(
  engine: Engine,
  render: RenderSystem,
  musket: PlayerMusket,
  visuals: PlayerMusketVisuals,
  options: FpAttachOptions,
): Promise<FpHandle | null> {
  const existing = handles.get(musket);
  if (existing) return existing;
  const packs = options.packs ?? getPackLoader();
  if (!options.assets && !packs.has(FP_MANIFEST_PATH, FP_CLIPS_PATH)) return null;
  const renderer = render.gpu;
  const tier = tierForSize(options.preset.textureTier);
  const assets = options.assets ?? packAssets(renderer, packs, tier);

  let skin: FpSkin | null = options.skin ?? null;
  if (options.skin === undefined && renderer) {
    try {
      const rt = await import('../../../render/materials/skin-runtime');
      if (rt.skinAssetsAvailable(packs))
        skin = await rt.characterSkinFor(renderer, options.preset.id, { packs });
    } catch (error) {
      log.warn('first-person skin material unavailable', error);
    }
  }

  const warm = (): Promise<void> =>
    renderer && options.warm !== false
      ? withTimeout(render.compile(), WARM_TIMEOUT_MS)
      : Promise.resolve();
  const outfit = armsForOutfit(musket.outfit ?? options.outfit);
  let view: FpView;
  try {
    view = await FpView.create({
      camera: render.camera,
      assets,
      outfit,
      variant: variantForItem(musket.item.id),
      skin,
      ownDepth: options.ownDepth !== false,
      // E-24: the WebGL2 fallback's clip depth runs -w..w, WebGPU's 0..w.
      clipRange: renderer && render.backend === 'webgl2' ? 'minus-one' : 'zero-one',
      warm,
    });
  } catch (error) {
    log.warn('first-person arms did not load; keeping the placeholder musket', error);
    return null;
  }
  // Shaders compile with the arms parked under the ground, then they come up.
  if (renderer && options.warm !== false) {
    view.park(true);
    try {
      await warm();
    } finally {
      view.park(false);
    }
  }
  const headBob = options.headBob;
  if (headBob) view.motion.gainOf = () => (headBob() ? 1 : 0.4);
  visuals.setFp(view);

  const wall = new FpWallProbe(render.camera);
  const disposers: Array<() => void> = [
    () => wall.clear(),
    engine.addStateSection('fp', () => ({ ...view.state(), wall: wall.distance })),
    engine.addCommand('fp', (op, arg) => {
      switch (op) {
        case 'depth':
          view.setOwnDepth(arg !== false);
          break;
        case 'item':
          view.setItem(String(arg));
          break;
        case 'outfit':
          void view.setOutfit(String(arg));
          break;
        case 'bayonet':
          // E-24: the musket owns the bayonet; the view follows it (the driver's own flag
          // would be overwritten the next frame).
          musket.configure(
            arg === false ? { bayonetFixed: false } : { bayonet: true, bayonetFixed: true },
          );
          break;
        case 'thrust': {
          const can = musket.bayonet.fixed && musket.butt.ready && !musket.stowed;
          musket.press('melee');
          return can;
        }
        case 'wall':
          // E-24: a wall this many metres in front of the camera (false: take it down).
          if (typeof arg === 'number') wall.set(arg);
          else wall.clear();
          break;
        case 'motion':
          // Weight of the view-model (lag, walking bob, breathing, recoil): 0 off, 1 full.
          view.motion.scale = Math.max(0, Math.min(1.5, Number(arg)));
          break;
        case 'state':
          break;
        default:
          throw new RangeError(`fp: unknown ${String(op)}`);
      }
      return view.state();
    }),
    engine.debug.register('First-person arms', (ui) => {
      ui.text('outfit / piece', () => `${view.outfit} / ${view.driver.variant}`);
      ui.text('clip', () => {
        const p = view.driver.playback;
        return `${p.clip}${p.loop ? ' (loop)' : ''} x${p.timeScale.toFixed(2)}`;
      });
      ui.text('mode', () => view.driver.playback.mode);
      ui.text('posture', () => view.driver.posture);
      ui.number('view dip deg', () => view.driver.viewDipDeg);
      ui.toggle(
        'own depth range',
        () => view.ownDepth,
        (v) => view.setOwnDepth(v),
      );
      ui.toggle(
        'bayonet fixed',
        () => view.driver.bayonetFixed,
        (v) =>
          musket.configure(v ? { bayonet: true, bayonetFixed: true } : { bayonetFixed: false }),
      );
      ui.button('thrust', () => musket.press('melee'));
      ui.text('tracks without a bone', () => String(view.state().unboundTracks));
      ui.text(
        'meshes / tris',
        () => `${String(view.state().meshes)} / ${String(view.state().tris)}`,
      );
      const swap = ui.folder('Swap piece');
      for (const id of ['militia-musket', 'brown-bess-long', 'continental-musket', 'long-rifle'])
        swap.button(id, () => view.setItem(id));
    }),
  ];
  const handle: FpHandle = {
    view,
    dispose() {
      for (const d of disposers) d();
      visuals.setFp(null);
      view.dispose();
      handles.delete(musket);
    },
  };
  handles.set(musket, handle);
  return handle;
}
