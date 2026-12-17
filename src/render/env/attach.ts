/**
 * Environment attach (E-22): the mood sky, the colour grade, the kits and the trees, wired into
 * a RenderSystem. Lazy: nothing here is in the main chunk; the test scene and (later) level
 * assembly import it on demand.
 *
 *   const env = await attachEnvironment(engine, render, { preset, hour: 29.1 });
 *   env.setEnvironment({ hour: 33, transitionSeconds: 20 });   // mission `setEnvironment`
 *   await env.addTrees([{ id: 'tree_oak_a', x, y, z, rotY, scale }]);
 *   await env.addBuilding('lm_buckman_tavern', x, y, z, rotY);
 *
 * Debug: the "Environment" panel; `window.__game.command('env', ...)` and
 * `state().sections.environment` in test mode.
 */
import { Group, type Object3D } from 'three/webgpu';
import type { Engine } from '../../core/engine';
import { getPackLoader, type PackLoader } from '../../core/assets/pack-loader';
import { tierForSize, type TierId } from '../../core/assets/pack-format';
import { log } from '../../core/log';
import type { QualityPreset } from '../../core/presets';
import type { RenderSystem } from '../render-system';
import type { SkyLook } from '../sky';
import { freezeStatic } from '../freeze-static';
import { EnvironmentRig, type EnvironmentChange, type EnvTargets } from './environment';
import {
  KitCatalog,
  KitModels,
  buildingLod,
  buildingLodDistancesFor,
  loadKits,
  type KitCatalogView,
} from './kits';
import { repaintLeaves, tintImpostor, type LeafSeason } from './leaf-paint';
import { SkyDome } from './sky-dome';
import { azElToDir, decodeStars, type Look } from './sky-data';
import { loadSkySource, loadSkyTextures } from './sources';
import { PrecipLayer } from './weather-layer';
import { disposeGraph } from '../dispose-graph';
import { stepShelter } from './shelter-fade';
import {
  SOUND_SPEED,
  WEATHER_IDS,
  WeatherRig,
  applyWeather,
  isWeatherId,
  type WeatherId,
} from './weather';
import {
  TreeField,
  makeSpecies,
  type ImpostorMode,
  type TreePlacement,
  type TreeSpecies,
} from './tree-field';

declare module '../../core/game-events' {
  interface GameEvents {
    /** A weather change began (E-25); `seconds` is the transition length. */
    'weather.changed': { weather: WeatherId; seconds: number };
    /** A lightning strike (E-25); the thunder cue is `thunderDelay` seconds later. */
    'weather.lightning': { strength: number; distance: number; thunderDelay: number };
  }
}

/** Trees nearer than this keep casting shadows when they leave the view (shadows on only). */
const SHADOW_KEEP_M = 75;
/** Impostors cast shadows on presets whose shadow range is farther than this, m (E-34). */
const IMPOSTOR_SHADOW_FROM_M = 150;

export interface EnvironmentOptions {
  preset: QualityPreset;
  /** Start hour on the mission clock (0..24 wraps onto the keyframe clock). */
  hour?: number;
  /** Pin a mood by name at its own light angles instead of the clock. */
  mood?: string;
  impostor?: ImpostorMode;
  packs?: PackLoader;
  /** Load the kit tables (default true). */
  kits?: boolean;
  /**
   * Use the mood sky (default true). The moods are the slice's (18 and 19 April 1775); a
   * mission set in another season keeps the analytic sky with `sky: false` and still gets
   * the kits and trees.
   */
  sky?: boolean;
  /** Weather at the start (mission `environment.weather`); default clear. */
  weather?: WeatherId | string;
  /**
   * Season for leaf-card trees (mission `environment.season`, E-28). Trees whose glb carries
   * `env_tree_leaf__<paint>` materials (frontier and Saratoga oaks, chestnuts, maples) wear
   * that season's paint; without it they keep their baked paint. Winter keeps the baked paint.
   */
  season?: LeafSeason;
}

export interface AddTreesOptions {
  /** Overrides `EnvironmentOptions.season` for these placements. */
  season?: LeafSeason;
}

export interface EnvironmentHandle {
  readonly rig: EnvironmentRig | null;
  readonly dome: SkyDome | null;
  readonly kits: KitCatalog | null;
  readonly trees: TreeField | null;
  /** `sky`: the mood sky came up; `analytic`: no sky data in this build, the old sky stays. */
  readonly sky: 'mood' | 'analytic';
  setEnvironment(change: EnvironmentChange): void;
  /** Mission `setEnvironment { weather, transitionSeconds }` (E-25): sky, fog, light, grade, rain. */
  setWeather(weather: WeatherId | string, transitionSeconds?: number): void;
  readonly weather: WeatherRig;
  /**
   * E-30: under cover (`true`) rain and snow fade out over about 0.4 s and come back when
   * `false`; sky, fog and light keep the weather's look.
   */
  setShelter(covered: boolean): void;
  addTrees(placements: readonly TreePlacement[], options?: AddTreesOptions): Promise<number>;
  addBuilding(id: string, x: number, y: number, z: number, rotY?: number): Promise<Object3D | null>;
  state(): Record<string, unknown>;
  dispose(): void;
}

const handles = new WeakMap<RenderSystem, EnvironmentHandle>();

/** The handle attached to a render system, if any. */
export function environmentOf(render: RenderSystem): EnvironmentHandle | null {
  return handles.get(render) ?? null;
}

/**
 * The art sheets light every scene with a room environment map at the mood's `envIntensity`.
 * The engine has no environment map on Low (a cube sample on every surface), so the same fill
 * is an ambient light: an environment of mean radiance L reflects as `pi * L` times the albedo
 * where an ambient light of intensity I does as `I`; 1.9 is that with L about 0.6.
 */
export const FILL_GAIN = 1.9;

function toSkyLook(look: Look, fogScale: number, fill: number): SkyLook {
  const [x, y, z] = azElToDir(look.azimuthDeg, look.elevationDeg);
  return {
    direction: { x, y, z },
    elevationDeg: look.elevationDeg,
    lightColor: look.lightColor,
    lightIntensity: look.lightIntensity,
    hemiSky: look.hemiSky,
    hemiGround: look.hemiGround,
    hemiIntensity: look.hemiIntensity,
    fillColor: [
      0.6 + 0.4 * look.hemiSky[0],
      0.6 + 0.4 * look.hemiSky[1],
      0.6 + 0.4 * look.hemiSky[2],
    ],
    fillIntensity: look.envIntensity * FILL_GAIN * fill,
    fogColor: look.fogColor,
    fogDensity: look.fogDensity * fogScale,
    fogHeight: look.fogHeight,
  };
}

/** Ring impostors are baked under soft overcast light; this scales them to the mood's light. */
export function ringTint(look: Look): [number, number, number] {
  const REF = 1.1; // the noon mood's energy, so noon reads as baked
  const out: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const e =
      look.hemiSky[i]! * look.hemiIntensity * 0.6 +
      look.lightColor[i]! * look.lightIntensity * 0.25;
    out[i] = Math.min(1.25, e / REF);
  }
  return out;
}

/** Kit classes whose placed models are moved by a system after placement (never frozen). */
const MOVING_CLASSES: ReadonlySet<string> = new Set(['durham', 'oar', 'fieldgun']);

export async function attachEnvironment(
  engine: Engine,
  render: RenderSystem,
  options: EnvironmentOptions,
): Promise<EnvironmentHandle> {
  const existing = handles.get(render);
  if (existing) return existing;
  const packs = options.packs ?? getPackLoader();
  const tier: TierId = tierForSize(options.preset.textureTier);
  const disposers: Array<() => void> = [];
  const group = new Group();
  group.name = 'environment';
  render.scene.add(group);
  // disposeGraph, not removeFromParent: the renderer keeps a render object per placed mesh (E-21).
  disposers.push(() => disposeGraph(group));

  // --- kits (small JSON tables; the glbs load when something is placed) ---------------
  const kits = options.kits === false ? null : await loadKits(packs);
  const models = new KitModels(render.gpu, packs, tier);
  disposers.push(() => models.dispose());
  let trees: TreeField | null = null;
  const speciesCache = new Map<string, TreeSpecies | null>();
  const placed: Object3D[] = [];

  // --- weather (E-25) --------------------------------------------------------------------
  const clock = (): number => engine.loop.totalSteps / 60;
  const wx = new WeatherRig(isWeatherId(options.weather) ? options.weather : 'clear', {
    onStrike: (strike) =>
      engine.bus.emit('weather.lightning', {
        strength: strike.strength,
        distance: strike.distance,
        thunderDelay: strike.distance / SOUND_SPEED,
      }),
  });
  const precip = new PrecipLayer({ particleLayer: render.particles !== null });
  precip.addTo(render.particles ?? render.scene);
  disposers.push(() => precip.dispose());
  /** Rain and snow take the colour of the air: the fog colour, a little lifted. */
  const precipTint = (): [number, number, number] => {
    const c = render.sky.fogColor.value;
    const l = Math.min(0.9, (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) * 1.35 + 0.015);
    return [l * 0.94, l * 0.97, l];
  };

  // Shelter fade: the share of rain and snow shown (see shelter-fade.ts). It lives here because
  // the weather tick sets the precipitation again every frame.
  let covered = false;
  let open = 1;
  let lastTick = performance.now() / 1000;
  const setPrecip = (): void => precip.set(wx.look.rain * open, wx.look.snow * open, precipTint());

  let rig: EnvironmentRig | null = null;
  const applyWeatherLook = (): void => {
    const l = wx.look;
    render.sky.setWeather(l);
    // A mood sky takes the exposure offset through its look; the analytic sky takes it here.
    if (!rig?.active) render.setExposure(l.exposureEV);
    rig?.refresh();
    setPrecip();
  };
  const weatherTick = (camera: { aspect: number }): void => {
    const now = performance.now() / 1000;
    const next = stepShelter(open, covered, now - lastTick);
    lastTick = now;
    const fading = next !== open;
    open = next;
    if (wx.update(clock())) applyWeatherLook();
    else if (fading || wx.look.rain > 0.01 || wx.look.snow > 0.01) setPrecip();
    precip.update(now, camera.aspect);
  };
  disposers.push(render.addPreRender('env-weather', weatherTick), () =>
    render.sky.setWeather(null),
  );
  if (wx.weather !== 'clear') applyWeatherLook();

  // --- sky -------------------------------------------------------------------------------
  const source = options.sky === false ? null : await loadSkySource(packs);
  let dome: SkyDome | null = null;
  let weatherSeconds = 8;
  let fogScale = 1;
  let fillScale = 1;
  let textureNote = 'none';
  if (source) {
    const stars = source.skies.starfield ? decodeStars(source.skies.starfield) : null;
    dome = new SkyDome({
      stars,
      moonScale: source.skies.moonScale,
      moonAngularDiameterDeg: source.skies.moonAngularDiameterDeg,
    });
    render.scene.add(dome.group);
    disposers.push(() => dome?.dispose());
    const sky = render.sky;
    const targets: EnvTargets = {
      apply(mood) {
        const look = applyWeather(mood, wx.look, wx.flash);
        dome!.visible = true;
        sky.setLook(toSkyLook(look, fogScale, fillScale));
        dome!.apply(look);
        render.setExposure(look.exposureEV);
        render.setGrade(look.grade);
        const t = ringTint(look);
        trees?.setTint(t[0], t[1], t[2]);
      },
      release() {
        dome!.visible = false;
        sky.setLook(null);
        render.setSun({});
        render.setExposure(wx.look.exposureEV);
        render.setGrade(null);
        trees?.setTint(1, 1, 1);
      },
    };
    rig = new EnvironmentRig(source.skies, targets, options.hour ?? 7.5);
    if (options.mood) rig.pin(options.mood);
    rig.update(clock());
    disposers.push(
      render.addPreRender('env-sky', (camera) => {
        rig!.update(clock());
        dome!.follow(camera);
      }),
      () => {
        targets.release();
      },
    );
    const gpu = render.gpu;
    if (gpu) {
      void loadSkyTextures(gpu, packs, tier)
        .then((t) => {
          dome?.setTextures({ milkyway: t.milkyway, moon: t.moon });
          textureNote = `${t.tier ?? 'none'}${t.milkyway ? ' haze' : ''}${t.moon ? ' moon' : ''}`;
          void render.compile();
        })
        .catch((error: unknown) => log.warn('sky textures failed', error));
    } else {
      log.info('sky textures wait for a started renderer; haze and moon are off');
    }
  } else {
    log.info(
      options.sky === false ? 'mood sky off' : 'no sky data in this build; the analytic sky stays',
    );
  }

  // --- trees and buildings ---------------------------------------------------------------
  /** A species in a season: a repainted variant lives under `<id>@<season>`. */
  const ensureSpecies = async (
    id: string,
    season: LeafSeason | undefined,
  ): Promise<TreeSpecies | null> => {
    const key = season ? `${id}@${season}` : id;
    if (speciesCache.has(key)) return speciesCache.get(key)!;
    const asset = kits?.get(id);
    let species: TreeSpecies | null = null;
    if (asset && asset.cls === 'tree') {
      try {
        let scene = await models.scene(asset.glb);
        let imp = asset.impostor ? await models.scene(asset.impostor.glb) : null;
        let variant = false;
        const paint = season ? repaintLeaves(scene, id, season) : null;
        if (paint) {
          scene = paint.scene;
          if (imp) imp = tintImpostor(imp, paint.tint);
          variant = true;
        }
        species = makeSpecies(variant ? { ...asset, id: key } : asset, scene, imp);
      } catch (error) {
        log.warn(`tree ${id} failed to load`, error);
      }
    }
    speciesCache.set(key, species);
    return species;
  };

  const addTrees = async (
    placements: readonly TreePlacement[],
    opts: AddTreesOptions = {},
  ): Promise<number> => {
    const season = opts.season ?? options.season;
    const ids = [...new Set(placements.map((p) => p.id))];
    const known = new Map<string, TreeSpecies>();
    const remap = new Map<string, string>();
    for (const id of ids) {
      const s = await ensureSpecies(id, season);
      if (s) {
        known.set(s.id, s);
        remap.set(id, s.id);
      }
    }
    if (known.size === 0) return 0;
    if (!trees) {
      trees = new TreeField({
        impostor: options.impostor ?? 'cross',
        shadowKeep: render.sky.sun.castShadow ? SHADOW_KEEP_M : 0,
        // E-34: where the shadow range (High 250 m, Ultra 400) reaches past the mesh bands,
        // the far crossed-quad trees shade the ground too. Low and Medium stop short of it.
        impostorShadows:
          render.sky.sun.castShadow && options.preset.shadows.distance > IMPOSTOR_SHADOW_FROM_M,
      });
      group.add(trees.group);
      if (rig?.look) {
        const t = ringTint(rig.look);
        trees.setTint(t[0], t[1], t[2]);
      }
      disposers.push(() => trees?.dispose());
      const field = trees;
      disposers.push(render.addPreRender('env-trees', (camera) => field.update(camera)));
    }
    for (const s of known.values()) trees.addSpecies(s);
    const n = trees.add(
      placements.map((p) => {
        const to = remap.get(p.id);
        return to && to !== p.id ? { ...p, id: to } : p;
      }),
    );
    void render.compile();
    return n;
  };

  const addBuilding = async (
    id: string,
    x: number,
    y: number,
    z: number,
    rotY = 0,
  ): Promise<Object3D | null> => {
    const asset = kits?.get(id);
    if (!asset) return null;
    try {
      const scene = await models.scene(asset.glb);
      const lod = buildingLod(
        scene,
        buildingLodDistancesFor(options.preset.id),
        render.sky.sun.castShadow,
      );
      lod.position.set(x, y, z);
      lod.rotation.y = rotY;
      // A building, bridge, floe or drift stays put: no per-frame matrix work (freeze-static.ts).
      // Boats, oars and field guns are re-aimed or carried by their systems and stay live.
      if (!MOVING_CLASSES.has(asset.cls)) freezeStatic(lod);
      group.add(lod);
      placed.push(lod);
      void render.compile();
      return lod;
    } catch (error) {
      log.warn(`building ${id} failed to load`, error);
      return null;
    }
  };

  // --- test hook, command, panel ------------------------------------------------------------
  const kitView = (): KitCatalogView | null => kits?.view() ?? null;
  const state = (): Record<string, unknown> => ({
    sky: source ? 'mood' : 'analytic',
    skyPack: source?.pack ?? null,
    tier,
    textures: textureNote,
    ...(rig ? { clock: rig.state() } : {}),
    dome: dome?.stats() ?? null,
    layers: dome?.layers ?? null,
    grade: render.grade ? 'on' : 'off',
    exposureEV: render.exposure,
    fogScale,
    fillScale,
    weather: { ...wx.state(), precip: precip.stats() },
    kits: kitView(),
    trees: trees ? { ...trees.stats(), impostor: trees.impostorMode } : null,
    buildings: placed.length,
  });
  const setEnvironment = (change: EnvironmentChange): void => {
    rig?.setEnvironment(change, engine.loop.totalSteps / 60);
  };
  const setWeather = (weather: WeatherId | string, transitionSeconds = 0): void => {
    if (!isWeatherId(weather)) {
      log.warn(`unknown weather "${String(weather)}"; keeping ${wx.weather}`);
      return;
    }
    wx.setWeather(weather, clock(), Math.max(0, transitionSeconds));
    engine.bus.emit('weather.changed', { weather, seconds: Math.max(0, transitionSeconds) });
    // A jump shows on this frame's hook; a transition starts from the next one.
  };
  disposers.push(
    engine.addStateSection('environment', state),
    engine.addCommand('env', (op, a, b) => {
      switch (op) {
        case undefined:
        case 'state':
          break;
        case 'hour':
          setEnvironment({ hour: Number(a), transitionSeconds: Number(b ?? 0) });
          rig?.update(engine.loop.totalSteps / 60);
          break;
        case 'mood':
          rig?.pin(a === null || a === undefined || a === 'none' ? null : String(a));
          rig?.update(engine.loop.totalSteps / 60);
          break;
        case 'layers':
          dome?.setLayers(a as { stars?: boolean; haze?: boolean; moon?: boolean });
          break;
        case 'grade':
          render.setGrade(a === false || a === 'off' ? null : (rig?.look?.grade ?? null));
          break;
        case 'impostor':
          trees?.setImpostorMode(String(a) as ImpostorMode);
          break;
        case 'fill':
          fillScale = Math.max(0, Number(a));
          rig?.refresh();
          rig?.update(engine.loop.totalSteps / 60);
          break;
        case 'weather':
          setWeather(String(a), Number(b ?? 0));
          break;
        case 'lightning':
          if (a === 'strike') wx.strike(clock(), Number(b ?? 1));
          else wx.lightningEnabled = a !== false && a !== 'off';
          break;
        case 'fog':
          fogScale = Math.max(0, Number(a));
          rig?.refresh();
          rig?.update(engine.loop.totalSteps / 60);
          break;
        default:
          throw new Error(`env: unknown op ${String(op)}`);
      }
      return state();
    }),
    engine.debug.register('Environment', (ui) => {
      ui.text('sky', () => (source ? `mood sky (${source.pack})` : 'analytic (no sky data)'));
      ui.text('mood', () => {
        const s = rig?.state();
        if (!s || s.mode !== 'mood') return 'analytic';
        return s.blend > 0.001
          ? `${s.mood} -> ${s.moodB} ${(s.blend * 100).toFixed(0)}%`
          : (s.mood ?? '-');
      });
      ui.number(
        'hour (clock 22 to 46)',
        () => Math.round((rig?.hour ?? 0) * 100) / 100,
        (v) => {
          rig?.setHour(v);
        },
        { min: 4, max: 48, step: 0.05 },
      );
      ui.button('to 05:00 over 10 s', () => setEnvironment({ hour: 29, transitionSeconds: 10 }));
      ui.button('to 09:00 over 10 s', () => setEnvironment({ hour: 9, transitionSeconds: 10 }));
      ui.button('to 22:00 over 10 s', () => setEnvironment({ hour: 22, transitionSeconds: 10 }));
      ui.text('body', () => {
        const l = rig?.look;
        return l ? `${l.body} az ${l.azimuthDeg.toFixed(0)} el ${l.elevationDeg.toFixed(1)}` : '-';
      });
      ui.number('exposure EV', () => Math.round(render.exposure * 100) / 100);
      ui.toggle(
        'grade',
        () => render.grade !== null,
        (v) => render.setGrade(v ? (rig?.look?.grade ?? null) : null),
      );
      ui.number(
        'ambient fill scale',
        () => fillScale,
        (v) => {
          fillScale = v;
          rig?.refresh();
        },
        { min: 0, max: 4, step: 0.1 },
      );
      ui.number(
        'fog scale',
        () => fogScale,
        (v) => {
          fogScale = v;
          rig?.refresh();
        },
        { min: 0, max: 4, step: 0.1 },
      );
      const wf = ui.folder('Weather');
      wf.text('weather', () => {
        const w = wx.state();
        return w.to ? `${w.weather} -> ${w.to} ${(w.blend * 100).toFixed(0)}%` : w.weather;
      });
      for (const id of WEATHER_IDS) wf.button(id, () => setWeather(id, weatherSeconds));
      wf.number(
        'transition seconds',
        () => weatherSeconds,
        (v) => {
          weatherSeconds = v;
        },
        { min: 0, max: 120, step: 1 },
      );
      wf.text('cover / sun / fog x', () => {
        const l = wx.look;
        return `${l.cover.toFixed(2)} / ${l.sunMul.toFixed(2)} / ${l.fogMul.toFixed(2)}`;
      });
      wf.text('rain / snow layer', () => {
        const p = precip.stats();
        return `${p.rain} / ${p.snow} (drawn ${p.drawn})`;
      });
      wf.toggle(
        'lightning',
        () => wx.lightningEnabled,
        (v) => {
          wx.lightningEnabled = v;
        },
      );
      wf.button('strike now', () => wx.strike(clock()));
      wf.text('strikes, flash', () => `${wx.state().strikes}, ${wx.flash.toFixed(2)}`);
      wf.number('update ms (avg)', () => wx.state().updateMs);
      const sky = ui.folder('Sky layers');
      for (const key of ['stars', 'haze', 'moon'] as const) {
        sky.toggle(
          key,
          () => dome?.layers[key] ?? false,
          (v) => dome?.setLayers({ [key]: v }),
        );
      }
      sky.text('dome', () => JSON.stringify(dome?.stats() ?? {}));
      const t = ui.folder('Trees');
      t.text('kits', () => {
        const k = kitView();
        return k
          ? `${k.assets} assets (${k.trees} trees, ${k.buildings} buildings); missing ${k.missing.length}`
          : 'off';
      });
      t.text('bands 0/1/2', () => (trees ? trees.stats().bands.join(' / ') : '-'));
      t.text('trees, culled', () =>
        trees ? `${trees.stats().trees}, ${trees.stats().culled}` : '-',
      );
      t.text('draws, tris', () =>
        trees ? `${trees.stats().draws}, ${Math.round(trees.stats().triangles)}` : '-',
      );
      t.number('update ms', () => Math.round((trees?.stats().updateMs ?? 0) * 1000) / 1000);
      t.number(
        'LOD0 under m',
        () => trees?.config.lod0Max ?? 0,
        (v) => {
          if (trees) trees.config.lod0Max = v;
          trees?.refresh();
        },
        { min: 5, max: 80, step: 1 },
      );
      t.number(
        'LOD1 under m',
        () => trees?.config.lod1Max ?? 0,
        (v) => {
          if (trees) trees.config.lod1Max = v;
          trees?.refresh();
        },
        { min: 20, max: 300, step: 5 },
      );
      t.text('impostor', () => trees?.impostorMode ?? '-');
      t.button('impostor: crossed quads', () => trees?.setImpostorMode('cross'));
      t.button('impostor: ring billboards', () => trees?.setImpostorMode('ring'));
      t.button('impostor: off', () => trees?.setImpostorMode('off'));
    }),
  );

  const handle: EnvironmentHandle = {
    rig,
    dome,
    kits,
    get trees() {
      return trees;
    },
    sky: source ? 'mood' : 'analytic',
    setEnvironment,
    setWeather,
    weather: wx,
    setShelter(c: boolean) {
      covered = c;
    },
    addTrees,
    addBuilding,
    state,
    dispose() {
      handles.delete(render);
      for (const d of disposers.splice(0).reverse()) d();
    },
  };
  handles.set(render, handle);
  return handle;
}
