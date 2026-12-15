/**
 * Mission audio (AU-01): connects the backend to a running mission.
 *
 *  - `playSound(sound, at?)` from the script: positional at the marker or zone centre when `at`
 *    is given, else plain.
 *  - Cutscene cues (ADR 0012 S-52): played `at` seconds after the cutscene starts, non-positional
 *    (S-57), on the fixed sim clock (S-56). Cancelled when the cutscene ends early or the
 *    mission goes away.
 *  - Musket bus events (`weapon.*`).
 *
 * The mission host reports script sounds and cutscene starts and ends through its audio hook
 * (`MissionLoadOptions.audio`); the caller passes `playSound`, `startCutscene` and `endCutscene`
 * of this object to it.
 */
import type { DebugControls } from '../core/debug/registry';
import type { Engine } from '../core/engine';
import { log } from '../core/log';
import type { CutsceneCue, MissionDef } from '../missions/schema';
import {
  AudioBackend,
  BUS_IDS,
  createBrowserContext,
  type AudioContextLike,
  type BusId,
  type ListenerPose,
  type PlayRecord,
} from './backend';
import { CueScheduler } from './cues';
import { getRecipe } from './sounds';
import type { AudioHost } from './host';
import { createLazyMusic, type LazyMusic, type LazyMusicOptions } from './music/lazy';
import { applyMoment, soundCue } from './music/moments';
import { CUE_IDS, type MomentDetail, type MomentKind, type MusicProbe } from './music/types';
import { createPositionLookup, type PositionLookup } from './spatial';
import {
  MISFIRE_SOUNDS,
  SOUND_BAYONET_FIX,
  SOUND_BAYONET_REMOVE,
  SOUND_BUTT_BLOW,
  SOUND_BUTT_SWING,
  SOUND_CLICK,
  SOUND_FIRED,
  SOUND_IMPACT_BODY,
  SOUND_IMPACT_GROUND,
  SOUND_PAN_FLASH,
  SOUND_RELOADED,
  SOUND_SABRE_SWING,
  STAGE_SOUNDS,
  thunderFor,
  weaponSoundIds,
} from './weapon-sounds';
import { spaceFor } from './space';
import { attachWorldAudio, worldSoundIds } from './world-audio';

const RAIN_SOUND = 'snd-rain-loop';
const RAIN_SOUND_SECONDS = 8;
/** A bed is laid again this long before it ends: the equal-power fades cross. */
const BED_SEAM = 0.8;

/** Rain bed gain for a weather id: 0 for none. */
function rainGain(weather: string): number {
  return weather === 'rain' ? 1 : weather === 'storm' ? 1.4 : 0;
}

export interface MissionAudioOptions {
  engine: Engine;
  def: MissionDef;
  /** The listener this frame (eye position and look direction); null until the player exists. */
  listener: () => ListenerPose | null;
  /** Low preset: HRTF off. */
  lowQuality?: boolean;
  /** Stage the mission is in, for stage-scoped marker ids. Default the first stage. */
  currentStage?: () => string;
  /** False once the mission was replaced or unloaded; pending cues are then dropped. */
  isActive?: () => boolean;
  /** Test seam: a context factory (default the browser's). */
  createContext?: () => AudioContextLike | null;
  /** Where the first user gesture is heard (default `window`). */
  gestureTarget?: EventTarget | null;
  /** Voice cap (default 24). */
  maxVoices?: number;
  /**
   * A host made earlier (title screen): its backend and music carry on into the mission, and
   * disposing the mission audio leaves them running. Without one a fresh backend is built.
   */
  host?: AudioHost;
  /** Music options (test seams). */
  music?: LazyMusicOptions;
}

/** What a playtest can read through `window.__mission.audio`. */
export interface AudioProbe {
  state: string;
  voices: number;
  requests: PlayRecord[];
  /** Cues that fired, with the cutscene-relative second they fired at. */
  cuesFired: Array<{ cutscene: string; sound: string; at: number; elapsed: number }>;
  pendingCues: string[];
  buses: Record<string, { gain: number; muted: boolean }>;
  counts: AudioBackend['counts'];
  /** Plays of the world sounds left out of `requests` (footsteps, hooves, menus, birds). */
  world: Record<string, number>;
  /** Music: current cue, bus gain, voices, recent requests. */
  music: MusicProbe;
}

export interface MissionAudio {
  readonly backend: AudioBackend;
  readonly cues: CueScheduler;
  /** The music player (key moments only; see src/audio/music). */
  readonly music: LazyMusic;
  /**
   * A game moment the music reacts to. Choice, outcome and cutscene moments are picked up from
   * the engine bus by themselves; History Notes and the title are called by the UI.
   */
  moment(kind: MomentKind, detail?: MomentDetail): void;
  /** Plays a script sound (what `MissionWorld.playSound` does). */
  playSound(sound: string, at?: string, loop?: boolean): void;
  /** Ends a looping bed. */
  stopSound(sound: string): void;
  /**
   * A cutscene began (the host's `cutsceneStarted`): its cues are timed from now. A cutscene the
   * script starts during a sim step does not count that step (the host's hold begins part-way
   * through it). The mission's intro starts inside `mission.load`, before the first step, so its
   * first start counts from zero, which puts the cue seconds on the cutscene's own clock.
   * `skipFirstStep` overrides either rule.
   */
  startCutscene(id: string, options?: { skipFirstStep?: boolean }): void;
  /** A cutscene finished or was skipped (the host's `cutsceneEnded`): its pending cues drop. */
  endCutscene(id: string): void;
  probe(): AudioProbe;
  dispose(): void;
}

/** Sound ids a mission names (script actions and cutscene cues), for loading them ahead. */
export function missionSoundIds(def: MissionDef): string[] {
  const ids = new Set<string>();
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (o['do'] === 'playSound' && typeof o['sound'] === 'string') ids.add(o['sound']);
      for (const k of Object.keys(o)) walk(o[k]);
    }
  };
  walk(def);
  for (const c of def.cutscenes) for (const cue of c.cues ?? []) ids.add(cue.sound);
  // E-19: a mission with a gun drill plays the single report on `gun.fired`.
  if (JSON.stringify(def).includes('"gun-drill"')) {
    ids.add('snd-gun-fire');
    ids.add('snd-canister');
  }
  return [...ids];
}

/** The report by the drill's round (canister is a scatter of tin and shot; the rest is round shot). */
const GUN_REPORTS: Readonly<Record<string, string>> = {
  canister: 'snd-canister',
  swivel: 'snd-swivel-gun',
};

export function createMissionAudio(options: MissionAudioOptions): MissionAudio {
  const { engine, def } = options;
  const hosted = options.host !== undefined;
  const backend =
    options.host?.backend ??
    new AudioBackend({
      createContext: options.createContext ?? createBrowserContext,
      lowQuality: options.lowQuality ?? false,
      synthWorker: options.createContext === undefined,
      ...(options.maxVoices !== undefined ? { maxVoices: options.maxVoices } : {}),
      onMissing: (id) => {
        if (import.meta.env.DEV) log.warn(`audio: no sound named "${id}"`);
      },
    });
  const music = options.host?.music ?? createLazyMusic(backend, options.music);
  const positions: PositionLookup = createPositionLookup(def, options.currentStage);
  const cuesFired: AudioProbe['cuesFired'] = [];
  const cutsceneCues = new Map<string, CutsceneCue[]>(
    def.cutscenes.filter((c) => c.cues?.length).map((c) => [c.id, c.cues as CutsceneCue[]]),
  );

  const cues = new CueScheduler(
    (cue, cutscene, elapsed) => {
      cuesFired.push({ cutscene, sound: cue.sound, at: cue.at, elapsed });
      if (cuesFired.length > 200) cuesFired.shift();
      backend.play(cue.sound, { source: 'cue' });
      const m = soundCue(cue.sound);
      if (m) music.play(m.cue, { delayMs: m.delayMs, source: `cutscene:${cutscene}` });
    },
    { skipFirstAdvance: true },
  );

  const moment = (kind: MomentKind, detail?: MomentDetail): void => {
    applyMoment(music, kind, detail);
  };

  /** Looping beds (`playSound` with `loop`): re-laid end to end with a short overlap. */
  // An array, not a Map: the audio step walks it at 60 Hz and a Map iterator allocates.
  const loops: Array<{ sound: string; at: string | undefined; left: number }> = [];
  const playSound = (sound: string, at?: string, loop?: boolean): void => {
    if (loop === true) {
      const bed = { sound, at, left: 0 };
      const i = loops.findIndex((l) => l.sound === sound);
      if (i >= 0) loops[i] = bed;
      else loops.push(bed);
    }
    const m = soundCue(sound);
    if (m) music.play(m.cue, { delayMs: m.delayMs, source: `sound:${sound}` });
    // A bed is laid by the step system below, from the next step on.
    if (loop === true) return;
    if (at === undefined) {
      backend.play(sound, { source: 'action' });
      return;
    }
    const position = positions.resolve(at);
    if (!position && import.meta.env.DEV) log.warn(`audio: "${at}" is not a marker or zone`);
    backend.play(sound, { source: 'action', at, ...(position ? { position } : {}) });
  };

  const gesture =
    options.gestureTarget === undefined
      ? typeof window !== 'undefined'
        ? window
        : null
      : options.gestureTarget;
  if (gesture && !hosted) backend.unlockOnGesture(gesture);

  // Synthesise the mission's sounds, then the musket's and the player's own, one take per
  // timer tick once the context exists.
  let warmed = false;
  const warm = (): void => {
    if (warmed || !backend.ready) return;
    warmed = true;
    const ids = new Set([...missionSoundIds(def), ...weaponSoundIds(), ...worldSoundIds(def)]);
    const queue: Array<[string, number]> = [];
    for (const id of ids) for (let k = 0; k < backend.takes(id); k++) queue.push([id, k]);
    let i = 0;
    const next = (): void => {
      const job = queue[i++];
      if (!job || !backend.ready) return;
      backend.prepare(job[0], job[1]);
      setTimeout(next, 0);
    };
    setTimeout(next, 0);
  };
  backend.setSpace(spaceFor(def.id));
  /** Cutscenes running: the camera is not the player's, so no footsteps. */
  const scenes = new Set<string>();

  /** The intro cutscene has not started yet; its first start comes from `mission.load`. */
  let introPending: string | null = def.intro.cutscene;
  /** Thunder waiting for its delay to run out (sim seconds; a paused game holds it). */
  const thunder: Array<{ left: number; sound: string; gain: number }> = [];
  // E-20 rain bed: re-laid end to end while the weather is rain or storm (starts the moment it
  // turns, and at mission start when the mission opens in rain).
  let raining = rainGain(def.environment.weather);
  let rainLeft = 0;
  const off: Array<() => void> = [
    engine.bus.on('weather.changed', (e) => {
      const g = rainGain(e.weather);
      if (g > 0 && raining === 0) rainLeft = 0;
      raining = g;
    }),
    engine.addStepSystem('audio', (_w, dt) => {
      if (engine.time.isPaused) return;
      if (raining > 0 && (!options.isActive || options.isActive())) {
        rainLeft -= dt;
        if (rainLeft <= 0) {
          // A blocked play (no gesture yet) tries again in a second; a played one runs 8 s less
          // the faded seam.
          rainLeft = backend.play(RAIN_SOUND, { source: 'weather', gain: raining })
            ? RAIN_SOUND_SECONDS - 0.9
            : 1;
        }
      }
      if (loops.length > 0 && (!options.isActive || options.isActive())) {
        for (let i = 0; i < loops.length; i++) {
          const l = loops[i]!;
          const sound = l.sound;
          l.left -= dt;
          if (l.left > 0) continue;
          const seconds = getRecipe(sound)?.seconds ?? 8;
          const position = l.at === undefined ? undefined : positions.resolve(l.at);
          const played = backend.play(sound, {
            source: 'action',
            ...(l.at !== undefined ? { at: l.at } : {}),
            ...(position ? { position } : {}),
          });
          // A blocked play (no gesture yet) tries again in a second.
          l.left = played ? Math.max(1, seconds - BED_SEAM) : 1;
        }
      }
      for (let i = thunder.length - 1; i >= 0; i--) {
        const t = thunder[i]!;
        t.left -= dt;
        if (t.left > 0) continue;
        thunder.splice(i, 1);
        backend.play(t.sound, { source: 'weather', gain: t.gain });
      }
      if (options.isActive && !options.isActive()) {
        cues.cancelAll();
        thunder.length = 0;
        return;
      }
      cues.advance(dt);
    }),
    engine.addFrameSystem('audio-listener', () => {
      warm();
      const pose = options.listener();
      if (pose) backend.setListener(pose);
    }),
    // Wading: a splash a stride (wading.ts), a little under the weapon sounds.
    engine.bus.on('player.wadeStep', () => backend.play('snd-wade-step', { source: 'action' })),
    // E-19: one field-gun report where the piece stands (gameplay/gun).
    engine.bus.on('gun.fired', (e) =>
      backend.play(GUN_REPORTS[e.variant ?? ''] ?? 'snd-gun-fire', {
        source: 'action',
        position: { x: e.x, y: e.y, z: e.z },
      }),
    ),
    engine.bus.on('weapon.fired', () => backend.play(SOUND_FIRED, { source: 'weapon' })),
    engine.bus.on('weapon.panFlash', () => backend.play(SOUND_PAN_FLASH, { source: 'weapon' })),
    engine.bus.on('weapon.click', () => backend.play(SOUND_CLICK, { source: 'weapon' })),
    engine.bus.on('weapon.misfire', (e) => {
      const id = MISFIRE_SOUNDS[e.kind];
      if (id) backend.play(id, { source: 'weapon' });
    }),
    engine.bus.on('weapon.stage', (e) => {
      const id = STAGE_SOUNDS[e.stage];
      if (id) backend.play(id, { source: 'weapon' });
    }),
    engine.bus.on('weapon.reloaded', () => backend.play(SOUND_RELOADED, { source: 'weapon' })),
    engine.bus.on('weapon.impact', (e) =>
      backend.play(e.target ? SOUND_IMPACT_BODY : SOUND_IMPACT_GROUND, {
        source: 'weapon',
        position: { x: e.x, y: e.y, z: e.z },
      }),
    ),
    // E-19 butt stroke: the swing sounds as the wind-up starts, the blow when it lands on a
    // body. A blow into the air (`strike` with no hit) stays silent; the swing covers it.
    engine.bus.on('weapon.melee', (e) => {
      if (e.phase !== 'swing') return;
      backend.play(e.weapon === 'sabre' ? SOUND_SABRE_SWING : SOUND_BUTT_SWING, {
        source: 'weapon',
      });
    }),
    engine.bus.on('weapon.meleeHit', () => backend.play(SOUND_BUTT_BLOW, { source: 'weapon' })),
    // E-24 bayonet: steel on the muzzle while it is fixed, the scrape of drawing it off. A drill
    // broken off by a sprint is silent; `fixed` and `off` close the drill without a second sound.
    engine.bus.on('weapon.bayonet', (e) => {
      if (e.cancelled) return;
      if (e.phase === 'fixing') backend.play(SOUND_BAYONET_FIX, { source: 'weapon' });
      else if (e.phase === 'removing') backend.play(SOUND_BAYONET_REMOVE, { source: 'weapon' });
    }),
    // E-25 weather: the thunder arrives `thunderDelay` seconds after the flash (distance over the
    // speed of sound), near strikes as a crack and a roll, far ones as the roll alone.
    engine.bus.on('weather.lightning', (e) => {
      const { sound, gain } = thunderFor(e.strength, e.distance);
      thunder.push({ left: Math.min(20, Math.max(0, e.thunderDelay)), sound, gain });
      if (thunder.length > 6) thunder.shift();
    }),
    // Key moments from the mission itself: a choice card on screen, the choice made, the end.
    engine.bus.on('time.choiceFreeze', (e) => {
      if (e.active) moment('choiceShown');
    }),
    engine.bus.on('mission.choice', () => moment('choiceResolved')),
    engine.bus.on('mission.ended', (e) => {
      loops.length = 0;
      const kind =
        e.kind === 'pass' || e.kind === 'fail' || e.kind === 'whatif' ? e.kind : undefined;
      moment('outcome', { ...(kind ? { outcome: kind } : {}), grade: e.grade });
    }),
    registerPanel(engine, backend, cues, music),
    attachWorldAudio({
      engine,
      def,
      backend,
      listener: options.listener,
      inCutscene: () => scenes.size > 0,
      ...(options.isActive ? { isActive: options.isActive } : {}),
    }),
  ];

  const audio: MissionAudio = {
    backend,
    cues,
    music,
    moment,
    playSound,
    stopSound: (sound) => {
      const i = loops.findIndex((l) => l.sound === sound);
      if (i >= 0) loops.splice(i, 1);
    },
    startCutscene: (id, startOptions = {}) => {
      const fromLoad = introPending !== null && id === introPending;
      if (fromLoad) introPending = null;
      scenes.add(id);
      moment('cutsceneStarted', { cutscene: id });
      cues.start(id, cutsceneCues.get(id), startOptions.skipFirstStep ?? !fromLoad);
    },
    endCutscene: (id) => {
      scenes.delete(id);
      cues.cancel(id);
      moment('cutsceneEnded', { cutscene: id });
    },
    probe: () => ({
      state: backend.state,
      voices: backend.activeVoices,
      requests: [...backend.requests()],
      cuesFired: [...cuesFired],
      pendingCues: cues.pending(),
      buses: Object.fromEntries(
        BUS_IDS.map((b) => [b, { gain: backend.getBusGain(b), muted: backend.isMuted(b) }]),
      ),
      counts: { ...backend.counts },
      world: backend.tallies(),
      music: music.probe(),
    }),
    dispose() {
      cues.cancelAll();
      thunder.length = 0;
      for (const f of off.splice(0)) f();
      if (hosted) music.stop(300);
      else {
        music.dispose();
        backend.dispose();
      }
    },
  };
  return audio;
}

/** Sounds to judge by ear: `[label, id, metres ahead (0 = at the ear)]`. */
const LISTEN: ReadonlyArray<readonly [string, string, number]> = [
  ['musket, yours', 'wpn-musket-report', 0],
  ['musket, 20 m', 'wpn-musket-near', 20],
  ['musket, 200 m', 'wpn-musket-far', 200],
  ['field gun, 40 m', 'snd-gun-fire', 40],
  ['field gun, 400 m', 'snd-gun-fire', 400],
  ['volley', 'snd-volley-regulars', 40],
  ['ramming', 'wpn-ram', 0],
  ['step, dirt', 'snd-step-dirt', 0],
  ['step, grass', 'snd-step-grass', 0],
  ['step, snow', 'snd-step-snow', 0],
  ['step, wood', 'snd-step-wood', 0],
  ['step, mud', 'snd-step-mud', 0],
  ['step, stone', 'snd-step-stone', 0],
  ['hoof', 'snd-hoof-dirt', 0],
  ['horse neigh, 15 m', 'snd-horse-neigh', 15],
  ['horse snort', 'snd-horse-snort', 0],
  ['oar', 'snd-oar-stroke', 0],
  ['oar, muffled', 'snd-oar-muffled', 0],
  ['bird', 'snd-bird-song', 10],
  ['owl', 'snd-owl-hoot', 30],
  ['wind gust', 'snd-wind-gust', 0],
  ['menu tick', 'snd-ui-click', 0],
];

function registerListen(folder: DebugControls, backend: AudioBackend): void {
  folder.text('world sounds so far', () =>
    Object.entries(backend.tallies())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([id, n]) => `${id.replace(/^(snd|wpn)-/, '')} ${n}`)
      .join(', '),
  );
  for (const [label, id, ahead] of LISTEN) {
    folder.button(label, () => {
      backend.unlock();
      const at = ahead > 0 ? backend.ahead(ahead) : null;
      backend.play(id, { source: 'debug', ...(at ? { position: at } : {}) });
    });
  }
}

/** The "Audio" debug panel: bus levels and mutes, voices, the last 10 sounds. */
function registerPanel(
  engine: Engine,
  backend: AudioBackend,
  cues: CueScheduler,
  music: LazyMusic,
): () => void {
  return engine.debug.register('Audio', (ui) => {
    ui.text('context', () => `${backend.state} | ${backend.maxVoices} voice cap`);
    ui.text('voices', () => {
      const n = backend.activeVoices;
      return n === 0 ? '0' : `${n}: ${backend.activeSounds().slice(-4).join(', ')}`;
    });
    ui.text(
      'played / stolen / blocked',
      () => `${backend.counts.played} / ${backend.counts.stolen} / ${backend.counts.blocked}`,
    );
    ui.text('pending cues', () => String(cues.pendingCount));
    const bus = ui.folder('Buses');
    for (const id of BUS_IDS as readonly BusId[]) {
      bus.number(
        `${id} level`,
        () => backend.getBusGain(id),
        (v) => backend.setBusGain(id, v),
        { min: 0, max: 1, step: 0.01 },
      );
      bus.toggle(
        `${id} mute`,
        () => backend.isMuted(id),
        (m) => backend.setMuted(id, m),
      );
    }
    const mus = ui.folder('Music');
    mus.text('cue', () => {
      const p = music.probe();
      const base = p.current ?? (p.pending ? `${p.pending} (waiting)` : 'none');
      return `${base}${p.loaded ? '' : ' [not loaded]'} | ${p.voices}/${p.voiceCap} voices`;
    });
    mus.text('last request', () => {
      const r = music.probe().requests.at(-1);
      return r ? `${r.cue} [${r.source}, ${r.result}]` : '-';
    });
    for (const cue of CUE_IDS) {
      mus.button(`music: ${cue}`, () => {
        backend.unlock();
        music.play(cue, { source: 'debug', pendingMs: 5000 });
      });
    }
    mus.button('music: stop', () => music.stop(600));
    const recent = ui.folder('Last sounds');
    for (let i = 0; i < 10; i++) {
      recent.text(`#${i + 1}`, () => {
        const list = backend.recent();
        const r = list[list.length - 1 - i];
        return r
          ? `${r.sound}${r.at ? ` @${r.at}` : ''} [${r.source}, ${r.result}${r.positional ? ', 3D' : ''}]`
          : '-';
      });
    }
    registerListen(ui.folder('Listen'), backend);
    const butt = ui.folder('Butt stroke sounds (AU-BUTT)');
    butt.text('last butt sound', () => {
      const r = backend
        .recent()
        .filter((x) => x.sound === SOUND_BUTT_SWING || x.sound === SOUND_BUTT_BLOW)
        .at(-1);
      return r ? `${r.sound} [${r.source}, ${r.result}]` : '-';
    });
    butt.button('play swing', () => {
      backend.unlock();
      backend.play(SOUND_BUTT_SWING, { source: 'debug' });
    });
    butt.button('play blow', () => {
      backend.unlock();
      backend.play(SOUND_BUTT_BLOW, { source: 'debug' });
    });
    butt.button('play swing then blow', () => {
      backend.unlock();
      backend.play(SOUND_BUTT_SWING, { source: 'debug' });
      setTimeout(() => backend.play(SOUND_BUTT_BLOW, { source: 'debug' }), 300);
    });
    ui.button('play test bell', () => {
      backend.unlock();
      backend.play('snd-bell-distant', { source: 'debug' });
    });
  });
}
