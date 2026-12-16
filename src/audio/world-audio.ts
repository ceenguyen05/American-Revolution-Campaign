/**
 * Sound for what happens in the world that no script names: the player's own feet and body,
 * horse, boat, other men's muskets, the small menu notices and the calls over the ambient
 * beds. It only listens (bus events and read-only commands), so gameplay never imports audio.
 * Everything here is `quiet` in the backend: counted in `tallies()`, not in the request log.
 */
import type { Engine } from '../core/engine';
import type { MissionDef } from '../missions/schema';
import { Ambience, isTownMission } from './ambience';
import type { AudioBackend, ListenerPose, PlayOptions, Vec3Like } from './backend';
import { Footsteps, stepSound, surfaceFor, type Surface } from './footsteps';
import { MISFIRE_SOUNDS, STAGE_SOUNDS } from './weapon-sounds';

/** Another man's musket beyond this many metres is only the flat far report. */
export const NEAR_SHOT_M = 70;
/** At most this many reports start within one window: a volley is heard as a ragged one. */
export const SHOTS_PER_WINDOW = 6;
const SHOT_WINDOW = 0.15;

export interface WorldAudioOptions {
  engine: Engine;
  def: MissionDef;
  backend: AudioBackend;
  listener: () => ListenerPose | null;
  /** True while the camera is not the player's. */
  inCutscene: () => boolean;
  isActive?: () => boolean;
}

interface Pose {
  x: number;
  y: number;
  z: number;
}

/** What each stage of the gun drill sounds like (the report itself plays on `gun.fired`). */
export const GUN_STAGE_SOUNDS: Readonly<Record<string, string>> = {
  sponge: 'snd-gun-sponge',
  load: 'snd-gun-load',
  prime: 'snd-gun-prime',
  fire: 'snd-gun-match',
  runup: 'snd-gun-runup',
};
/** How often the drill is looked at, seconds. */
const GUN_POLL = 0.2;
/** A crew farther off than this cannot be heard at work, m. */
const GUN_WORK_RANGE = 60;

/** Stage sounds that differ by the drill's round. */
const GUN_VARIANT_STAGE: Readonly<Record<string, string>> = {
  'canister:load': 'snd-gun-canister-load',
};
/** A gun this close rings the ear and pulls the music and beds down, m. */
const RING_RANGE = 14;
/** Beyond this a man's musket work cannot be heard, m. */
const HANDLING_RANGE = 28;

interface GunState {
  pieces: ReadonlyArray<{ id: string; stage: string; crew: number; variant?: string }>;
}

/** The sound ids the player is sure to need in a mission, for rendering ahead. */
export function worldSoundIds(def: MissionDef): string[] {
  return [
    stepSound(surfaceFor(def)),
    'snd-land-thud',
    'snd-jump-rustle',
    'wpn-musket-near',
    'wpn-musket-far',
    'wpn-player-hit',
    // A battery rings the ear and works its canister by the book.
    ...(JSON.stringify(def).includes('"gun-drill"')
      ? ['snd-ear-ring', 'snd-gun-canister-load']
      : []),
  ];
}

export function attachWorldAudio(options: WorldAudioOptions): () => void {
  const { engine, def, backend } = options;
  const feet = new Footsteps();
  const ambience = new Ambience({
    season: def.environment.season,
    hour: def.environment.startHour,
    weather: def.environment.weather,
    interior: def.id.includes('below-deck'),
    town: isTownMission(def.id),
  });
  let weather = def.environment.weather;
  let airborne = 0;
  let wading = false;
  let aboard = false;
  let muffled = false;
  let gait = 'walk';
  let beats = 0;
  let strides = 0;
  let horseAt: Vec3Like | null = null;
  let windowStart = -1;
  let inWindow = 0;
  let noticeAt = -1;
  /** Seconds of play, and things waiting on it. */
  let clock = 0;
  const later: Array<{ at: number; run: () => void }> = [];
  /** Where each man last fired from: the place his body falls. */
  const lastAt = new Map<string, Vec3Like>();

  /** The stage each gun was last seen in. */
  const gunStages = new Map<string, string>();
  let gunWait = 0;

  const play = (sound: string, extra: PlayOptions = {}): void => {
    backend.play(sound, { quiet: true, source: 'world', ...extra });
  };
  const after = (seconds: number, run: () => void): void => {
    if (later.length < 16) later.push({ at: clock + seconds, run });
  };
  const active = (): boolean => !options.isActive || options.isActive();
  const seated = (): boolean =>
    engine.hasCommand('horse.seated') && engine.command('horse.seated') === true;
  const pose = (): Pose | null =>
    engine.hasCommand('player.pose') ? ((engine.command('player.pose') as Pose) ?? null) : null;

  /** The level names the ground under a point (road, yard, green, wood); else the mission's own. */
  const surfaceAt = (x: number, z: number): Surface => {
    const base = surfaceFor(def, weather);
    if (!engine.hasCommand('level.surfaceAt')) return base;
    const kind = engine.command('level.surfaceAt', x, z);
    if (kind === 'wood') return 'wood';
    if (base === 'snow' || base === 'wood') return base;
    // A paved street, else beaten earth; a wet road stays mud.
    if (kind === 'road') return base === 'stone' ? 'stone' : base === 'mud' ? 'mud' : 'dirt';
    if (kind === 'yard') return base === 'stone' ? 'stone' : base === 'mud' ? 'mud' : 'dirt';
    if (kind === 'green') return base === 'mud' ? 'mud' : 'grass';
    return base;
  };

  // --- feet and body ----------------------------------------------------------------------
  const walk = (dt: number): void => {
    if (airborne > 0) airborne -= dt;
    if (options.inCutscene() || aboard || seated()) {
      feet.reset();
      return;
    }
    const p = pose();
    if (!p) return;
    const ear = options.listener();
    const fall = feet.update(p.x, p.y, p.z, ear ? ear.y - p.y : 0, dt);
    if (!fall || airborne > 0 || wading) return;
    play(stepSound(surfaceAt(p.x, p.z)), {
      gain: fall.gain,
      rate: fall.rate,
      group: 'feet',
      groupCap: 3,
    });
    if (fall.running && ++strides % 2 === 0)
      play('snd-gear-rattle', { group: 'gear', groupCap: 2 });
  };

  // --- the gun crews ----------------------------------------------------------------------
  /** Reads the drill (a mission without one has no `gun` command) and sounds each new stage. */
  const gunWork = (dt: number): void => {
    gunWait -= dt;
    if (gunWait > 0) return;
    gunWait = GUN_POLL;
    if (!engine.hasCommand('gun') || !engine.hasCommand('level.guns')) return;
    const state = engine.command('gun') as GunState | null;
    const ear = options.listener();
    if (!state || !ear) return;
    const guns = engine.command('level.guns') as ReadonlyArray<Vec3Like & { id: string }>;
    for (const p of state.pieces) {
      const before = gunStages.get(p.id);
      gunStages.set(p.id, p.stage);
      const sound = GUN_VARIANT_STAGE[`${p.variant}:${p.stage}`] ?? GUN_STAGE_SOUNDS[p.stage];
      // Nothing on the first look: the crew may be half way through.
      if (before === undefined || before === p.stage || !sound || p.crew <= 0) continue;
      const g = guns.find((x) => x.id === p.id);
      if (!g || Math.hypot(g.x - ear.x, g.z - ear.z) > GUN_WORK_RANGE) continue;
      play(sound, { position: { x: g.x, y: g.y + 0.9, z: g.z }, group: 'gun-work', groupCap: 4 });
    }
  };

  // --- horse ------------------------------------------------------------------------------
  /** Under the rider, or out in the world where the horse is. */
  const fromHorse = (x?: number, z?: number): PlayOptions => {
    if (x !== undefined && z !== undefined) {
      const ear = options.listener();
      horseAt = { x, y: (ear?.y ?? 1.6) - 0.8, z };
    }
    if (seated() || !horseAt) return {};
    return { position: horseAt };
  };
  const hoofSound = (x: number, z: number): string => {
    const s = surfaceAt(x, z);
    if (s === 'snow' || s === 'stone' || s === 'wood') return `snd-hoof-${s}`;
    return 'snd-hoof-dirt';
  };
  const HOOF_LEVEL: Readonly<Record<string, number>> = {
    walk: 0.55,
    trot: 0.75,
    canter: 0.9,
    gallop: 1.1,
  };

  // --- other men's muskets ----------------------------------------------------------------
  const otherShot = (npc: string, x: number, y: number, z: number): void => {
    ambience.hush();
    if (lastAt.size > 200) lastAt.clear();
    lastAt.set(npc, { x, y, z });
    if (clock - windowStart > SHOT_WINDOW || windowStart < 0) {
      windowStart = clock;
      inWindow = 0;
    }
    if (++inWindow > SHOTS_PER_WINDOW) return;
    const ear = options.listener();
    const d = ear ? Math.hypot(x - ear.x, z - ear.z) : 0;
    // The level may one day say what stands between; until then nothing muffles.
    const occluded =
      engine.hasCommand('level.occluded') && engine.command('level.occluded', x, y, z) === true;
    play(d < NEAR_SHOT_M ? 'wpn-musket-near' : 'wpn-musket-far', {
      occluded,
      position: { x, y, z },
      // The first is on time; the rest of a volley straggle.
      delay: inWindow === 1 ? 0 : (inWindow - 1) * 0.022,
      group: 'npc-fire',
      groupCap: 9,
    });
  };

  const notice = (sound: string): void => {
    if (noticeAt >= 0 && clock - noticeAt < 0.4) return;
    noticeAt = clock;
    play(sound);
  };

  const off: Array<() => void> = [
    engine.addStepSystem('audio-world', (_w, dt) => {
      if (engine.time.isPaused || !active()) return;
      clock += dt;
      for (let i = later.length - 1; i >= 0; i--) {
        if (later[i]!.at > clock) continue;
        const [due] = later.splice(i, 1);
        due!.run();
      }
      walk(dt);
      gunWork(dt);
      // A cutscene is composed with its own cues.
      if (options.inCutscene()) return;
      const call = ambience.update(dt);
      if (!call) return;
      const ear = options.listener();
      if (!ear) return;
      play(call.sound, {
        source: 'ambience',
        position: {
          x: ear.x + Math.sin(call.bearing) * call.distance,
          y: ear.y + call.height,
          z: ear.z + Math.cos(call.bearing) * call.distance,
        },
        group: 'ambience',
        groupCap: 3,
      });
    }),
    engine.bus.on('weather.changed', (e) => {
      weather = e.weather;
      ambience.setWeather(e.weather);
    }),
    engine.bus.on('player.jumped', () => {
      airborne = 2;
      play('snd-jump-rustle');
    }),
    engine.bus.on('player.landed', (e) => {
      airborne = 0;
      if (e.speed > 1.5) play('snd-land-thud', { gain: Math.min(1.3, 0.25 + e.speed / 6) });
    }),
    engine.bus.on('player.mantled', () => play('snd-mantle-scuff')),
    engine.bus.on('player.wade', (e) => {
      wading = e.depth > 0;
    }),
    engine.bus.on('weapon.fired', () => ambience.hush()),
    engine.bus.on('gun.fired', (e) => {
      ambience.hush();
      const ear = options.listener();
      if (!ear) return;
      const d = Math.hypot(e.x - ear.x, e.y - ear.y, e.z - ear.z);
      if (d > RING_RANGE) return;
      // The blast arrives first (a hair of travel time), then the world goes dull and rings.
      const near = 1 - d / RING_RANGE;
      after(0.04, () => {
        backend.duck(0.35, 0.03, 0.5 + near, 1.8 + near * 1.5);
        play('snd-ear-ring', { gain: 0.45 + near * 0.45, group: 'ring', groupCap: 1 });
      });
    }),
    engine.bus.on('npc.handling', (e) => {
      const ear = options.listener();
      if (!ear || Math.hypot(e.x - ear.x, e.z - ear.z) > HANDLING_RANGE) return;
      const sound = e.what.startsWith('misfire:')
        ? MISFIRE_SOUNDS[e.what.slice(8)]
        : e.what === 'cocked'
          ? 'wpn-half-cock'
          : STAGE_SOUNDS[e.what];
      if (!sound) return;
      // Worked quietly and in numbers: the men a line over, not the man at your elbow.
      play(sound, {
        position: { x: e.x, y: e.y, z: e.z },
        gain: 0.55,
        group: 'npc-handling',
        groupCap: 4,
      });
    }),
    engine.bus.on('weapon.interrupted', (e) => {
      if (e.spilled) play('wpn-spill');
    }),
    engine.bus.on('weapon.noRounds', () => play('wpn-empty-box')),
    engine.bus.on('weapon.bayonetBlocked', () => play('wpn-blocked')),

    engine.bus.on('npc.fired', (e) => otherShot(e.npc, e.x, e.y, e.z)),
    engine.bus.on('npc.playerHit', () => play('wpn-player-hit')),
    engine.bus.on('npc.died', (e) => {
      // The event names no place yet: where he stood when he last fired, else nothing.
      const q = e as { npc: string; x?: number; z?: number };
      const last = lastAt.get(q.npc);
      const ear = options.listener();
      const position =
        q.x !== undefined && q.z !== undefined ? { x: q.x, y: ear?.y ?? 0, z: q.z } : last;
      if (position)
        after(0.55, () => play('snd-body-fall', { position, group: 'falls', groupCap: 4 }));
    }),

    engine.bus.on('horse.placed', (e) => {
      fromHorse(e.x, e.z);
    }),
    engine.bus.on('horse.mounted', () => {
      play('snd-saddle-creak');
      after(0.7, () => play('snd-horse-snort', fromHorse()));
    }),
    engine.bus.on('horse.dismounted', (e) => {
      play('snd-saddle-creak');
      fromHorse(e.x, e.z);
    }),
    engine.bus.on('horse.gait', (e) => {
      gait = e.gait;
    }),
    engine.bus.on('horse.beat', (e) => {
      gait = e.gait;
      const at = fromHorse(e.x, e.z);
      play(hoofSound(e.x, e.z), {
        ...at,
        gain: HOOF_LEVEL[e.gait] ?? 0.7,
        group: 'hooves',
        groupCap: 5,
      });
      if (++beats % 8 === 0 && seated()) {
        play('snd-saddle-creak', {
          gain: gait === 'walk' ? 0.35 : 0.55,
          group: 'tack',
          groupCap: 1,
        });
      }
    }),
    engine.bus.on('horse.stumbled', (e) => play('snd-horse-scuffle', fromHorse(e.x, e.z))),
    engine.bus.on('horse.refused', () => {
      play('snd-horse-scuffle', fromHorse());
      after(0.35, () => play('snd-horse-snort', fromHorse()));
    }),
    engine.bus.on('horse.fell', (e) => {
      play('snd-horse-fall', fromHorse(e.x, e.z));
      after(0.5, () => play('snd-horse-neigh', fromHorse()));
    }),
    engine.bus.on('horse.rose', () => {
      play('snd-horse-scuffle', fromHorse());
      after(0.6, () => play('snd-horse-snort', fromHorse()));
    }),
    engine.bus.on('horse.blown', () => play('snd-horse-blow', fromHorse())),
    engine.bus.on('horse.recovered', () => play('snd-horse-snort', fromHorse())),
    engine.bus.on('horse.hit', (e) => {
      const at = fromHorse(e.x, e.z);
      play('wpn-impact-body', at);
      if (!e.fatal) after(0.15, () => play('snd-horse-neigh', at));
    }),
    engine.bus.on('horse.down', (e) => {
      const at = fromHorse(e.x, e.z);
      play('snd-horse-neigh', at);
      after(0.8, () => play('snd-horse-fall', at));
    }),
    engine.bus.on('horse.thrown', () => after(0.45, () => play('snd-land-thud', { gain: 1.3 }))),

    engine.bus.on('boat.boarded', () => {
      aboard = true;
      play('snd-boat-bump');
    }),
    engine.bus.on('boat.left', () => {
      aboard = false;
      play('snd-boat-bump', { gain: 0.7 });
    }),
    engine.bus.on('boat.gear', (e) => {
      muffled = e.noise === 'low' || e.noise === 'slow';
    }),
    engine.bus.on('boat.stroke', (e) => {
      play(muffled ? 'snd-oar-muffled' : 'snd-oar-stroke', {
        gain: e.gear === 'hard' ? 1.25 : 1,
        group: 'oars',
        groupCap: 3,
      });
    }),
    engine.bus.on('boat.arrived', () => play('snd-boat-scrape')),
    engine.bus.on('boat.swamped', () => play('snd-boat-swamp')),
    engine.bus.on('boat.lantern', () => play('snd-lantern-clink', { gain: 0.4 })),

    engine.bus.on('time.choiceFreeze', (e) => {
      if (e.active) notice('snd-ui-choice');
    }),
    engine.bus.on('mission.choice', () => play('snd-ui-confirm')),
    engine.bus.on('mission.objective', () => notice('snd-ui-objective')),
  ];

  return () => {
    later.length = 0;
    lastAt.clear();
    for (const f of off.splice(0)) f();
  };
}
