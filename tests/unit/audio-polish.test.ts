/**
 * Sound design audit (J-4): cue coverage across the whole source tree, headroom, ambience,
 * footsteps, weapon sounds and the Listen panel. Offline: every check renders recipes with the
 * repo's own DSP, no audio context.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Ambience, ambientVoices, isTownMission } from '../../src/audio/ambience';
import { LIMITER, LIMITER_TRIM, type AudioBackend } from '../../src/audio/backend';
import { SURFACES, stepSound } from '../../src/audio/footsteps';
import { LISTEN_GROUPS, browseOrder, listenIds, registerListen } from '../../src/audio/listen';
import { DEFAULT_MAX_VOICES } from '../../src/audio/backend';
import { RENDER_PEAK, SOUND_IDS, getRecipe } from '../../src/audio/sounds';
import {
  MISFIRE_SOUNDS,
  STAGE_SOUNDS,
  THUNDER_NEAR_M,
  thunderFor,
  weaponSoundIds,
} from '../../src/audio/weapon-sounds';
import { GUN_STAGE_SOUNDS, worldSoundIds } from '../../src/audio/world-audio';
import type { DebugControls } from '../../src/core/debug/registry';
import { sampleMission } from './fixtures/sample-mission';

const SRC = join(__dirname, '../../src');
const SR = 11025;
const ids = (list: readonly string[]): string[] => [...list];

/** Every `.ts` file under a folder. */
function tsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...tsFiles(p));
    else if (name.endsWith('.ts')) out.push(p);
  }
  return out;
}

/** Code with comment lines and trailing comments removed (ids named in prose are not cues). */
function codeOf(file: string): string {
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .map((l) => l.replace(/\s\/\/.*$/, ''))
    .join('\n');
}

const db = (v: number): number => 20 * Math.log10(Math.max(1e-9, v));

interface Stat {
  peak: number;
  rms: number;
  /** Zero crossings per second: a rough measure of how bright it is. */
  zcr: number;
  seconds: number;
  /** Loudness of 20 ms frames over the first 0.6 s, scaled to the loudest. */
  env: number[];
}

function stat(id: string, variant = 0): Stat {
  const r = getRecipe(id)!;
  const b = r.render(SR, variant);
  let peak = 0;
  let sq = 0;
  let zc = 0;
  for (let i = 0; i < b.length; i++) {
    const v = b[i]!;
    peak = Math.max(peak, Math.abs(v));
    sq += v * v;
    if (i > 0 && v >= 0 !== b[i - 1]! >= 0) zc++;
  }
  const frame = Math.floor(0.02 * SR);
  const env: number[] = [];
  let top = 1e-9;
  for (let f = 0; f < 30; f++) {
    let e = 0;
    for (let i = f * frame; i < Math.min(b.length, (f + 1) * frame); i++) e += b[i]! * b[i]!;
    env.push(Math.sqrt(e / frame));
    top = Math.max(top, env[f]!);
  }
  return {
    peak,
    rms: Math.sqrt(sq / b.length),
    zcr: zc / r.seconds,
    seconds: r.seconds,
    env: env.map((e) => e / top),
  };
}

describe('J-4 cue coverage', () => {
  it('resolves every sound id named in code anywhere in src (not only mission registries)', () => {
    const named = new Map<string, string>();
    for (const file of tsFiles(SRC)) {
      for (const m of codeOf(file).matchAll(/['"`]((?:snd|wpn)-[a-z0-9-]+)['"`]/g))
        if (!named.has(m[1]!)) named.set(m[1]!, file.slice(SRC.length + 1));
    }
    expect(named.size).toBeGreaterThan(150);
    const missing = [...named].filter(([id]) => !getRecipe(id)).map(([id, f]) => `${id} (${f})`);
    expect(missing).toEqual([]);
  });

  it('resolves the ids the game builds at run time', () => {
    const built: string[] = [
      ...SURFACES.map(stepSound),
      ...['snow', 'stone', 'wood', 'dirt'].map((s) => `snd-hoof-${s}`),
      ...Object.values(GUN_STAGE_SOUNDS),
      'snd-gun-canister-load',
      ...Object.values(STAGE_SOUNDS),
      ...Object.values(MISFIRE_SOUNDS),
      ...weaponSoundIds(),
      thunderFor(0.5, 100).sound,
      thunderFor(0.5, THUNDER_NEAR_M + 1).sound,
      ...worldSoundIds(sampleMission()),
    ];
    expect(built.filter((id) => !getRecipe(id))).toEqual([]);
  });

  it('plays every step surface and the water step, each with several takes', () => {
    expect([...SURFACES].sort()).toEqual(['dirt', 'grass', 'mud', 'snow', 'stone', 'wood']);
    for (const id of [...SURFACES.map(stepSound), 'snd-wade-step']) {
      const r = getRecipe(id)!;
      expect(r.bus, id).toBe('sfx');
      expect(r.variants ?? 1, id).toBeGreaterThanOrEqual(4);
      expect(r.jitter ?? 0, id).toBeGreaterThanOrEqual(0.05);
    }
  });
});

describe('J-4 headroom', () => {
  it('keeps every recipe under full scale, even at the widest level spread of a play', () => {
    const over: string[] = [];
    for (const id of SOUND_IDS) {
      const r = getRecipe(id)!;
      const worst = RENDER_PEAK * r.gain * (1 + 2 * (r.jitter ?? 0));
      if (worst > 1 + 1e-9) over.push(`${id} ${worst.toFixed(3)}`);
    }
    expect(over).toEqual([]);
  });

  it('renders no sample at or over 1.0 after the recipe gain (offline, three takes each)', () => {
    const loud: string[] = [];
    for (const id of SOUND_IDS) {
      const r = getRecipe(id)!;
      const takes = Math.min(3, r.variants ?? 1);
      for (let v = 0; v < takes; v++) {
        const b = r.render(SR, v);
        let peak = 0;
        for (const x of b) peak = Math.max(peak, Math.abs(x));
        if (peak * r.gain >= 1) loud.push(`${id}#${v} ${(peak * r.gain).toFixed(3)}`);
      }
    }
    expect(loud).toEqual([]);
  });

  /** The Web Audio compressor curve (static part), with its automatic make-up gain. */
  function limiterOut(inputLinear: number): number {
    const { threshold: T, knee: K, ratio: R } = LIMITER;
    const curve = (x: number): number => {
      if (2 * (x - T) < -K) return x;
      if (2 * Math.abs(x - T) <= K) return x + ((1 / R - 1) * (x - T + K / 2) ** 2) / (2 * K);
      return T + (x - T) / R;
    };
    const makeup = (1 / 10 ** (curve(0) / 20)) ** 0.6;
    return 10 ** (curve(db(inputLinear)) / 20) * makeup * LIMITER_TRIM;
  }

  it('limiter: a full voice cap of the loudest sound at once still leaves the output under 1.0', () => {
    const loudest = Math.max(...SOUND_IDS.map((id) => getRecipe(id)!.gain * RENDER_PEAK));
    for (const voices of [1, 4, 12, DEFAULT_MAX_VOICES]) {
      const out = limiterOut(loudest * voices);
      expect(out, `${voices} voices`).toBeLessThan(1);
    }
    // And it is a limiter, not a gate: quiet material passes at about its own level.
    expect(limiterOut(0.1)).toBeGreaterThan(0.08);
    expect(limiterOut(0.1)).toBeLessThan(0.12);
  });

  it('limiter: setting is a real ceiling (low threshold, high ratio, fast attack)', () => {
    expect(LIMITER.threshold).toBeLessThanOrEqual(-3);
    expect(LIMITER.ratio).toBeGreaterThanOrEqual(8);
    expect(LIMITER.attack).toBeLessThanOrEqual(0.005);
    expect(LIMITER_TRIM).toBeLessThanOrEqual(1);
  });
});

describe('J-4 ambience', () => {
  const day = { season: 'summer', hour: 10, weather: 'clear', interior: false } as const;
  const voices = (s: Parameters<typeof ambientVoices>[0]): string[] =>
    ambientVoices(s).map((v) => v.sound);

  it('has single calls for every season, hour, weather, roof and street, all in the library', () => {
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const)
      for (const hour of [1, 4.6, 8, 14, 19.9, 21])
        for (const weather of ['clear', 'overcast', 'rain', 'storm', 'snow', 'fog'] as const)
          for (const interior of [false, true])
            for (const town of [false, true]) {
              const list = ambientVoices({ season, hour, weather, interior, town });
              expect(list.length, `${season} ${hour} ${weather}`).toBeGreaterThan(0);
              for (const v of list) {
                expect(getRecipe(v.sound), v.sound).toBeDefined();
                expect(v.weight).toBeGreaterThan(0);
                expect(v.far).toBeGreaterThanOrEqual(v.near);
              }
            }
  });

  it('gives a town its dog, hammer and far bell by day, and a dog and bell at night', () => {
    expect(voices({ ...day, town: true })).toEqual(
      expect.arrayContaining(['snd-dog-bark', 'snd-hammer-nails', 'snd-bell-distant']),
    );
    expect(voices({ ...day, hour: 23, town: true })).toEqual(
      expect.arrayContaining(['snd-owl-hoot', 'snd-dog-bark', 'snd-bell-distant']),
    );
    expect(voices(day)).not.toContain('snd-hammer-nails');
    // Rain drowns the town out; below deck there is no street.
    expect(voices({ ...day, weather: 'rain', town: true })).toEqual(['snd-wind-gust']);
    expect(voices({ ...day, interior: true, town: true })).toEqual(['snd-timber-tick']);
  });

  it('knows which missions are in the streets', () => {
    expect(isTownMission('a3-king-street')).toBe(true);
    expect(isTownMission('a1-the-walk')).toBe(false);
  });

  it('winter and snow are windy, not full of birds; night has an owl', () => {
    const snow = { ...day, season: 'winter', weather: 'snow' } as const;
    expect(voices(snow)).not.toContain('snd-bird-song');
    expect(ambientVoices(snow).find((v) => v.sound === 'snd-wind-gust')!.weight).toBeGreaterThan(
      ambientVoices(day).find((v) => v.sound === 'snd-wind-gust')!.weight,
    );
    expect(voices({ ...day, hour: 1 })).toContain('snd-owl-hoot');
  });

  it('keeps calls spread out: never closer than 2.5 s, and varied (no one voice over 70 percent)', () => {
    const a = new Ambience({ ...day, town: true });
    const counts = new Map<string, number>();
    let last = -10;
    let t = 0;
    let n = 0;
    for (let i = 0; i < 6000; i++) {
      t += 0.1;
      const c = a.update(0.1);
      if (!c) continue;
      expect(t - last).toBeGreaterThanOrEqual(2.4);
      last = t;
      n++;
      counts.set(c.sound, (counts.get(c.sound) ?? 0) + 1);
    }
    expect(n).toBeGreaterThan(80);
    expect(Math.max(...counts.values()) / n).toBeLessThan(0.7);
    expect(counts.size).toBeGreaterThanOrEqual(4);
  });

  it('keeps every ambient recipe quiet enough to sit under a caption (except thunder)', () => {
    const loud: string[] = [];
    for (const id of SOUND_IDS) {
      const r = getRecipe(id)!;
      if (r.bus !== 'ambient' || id.startsWith('snd-thunder')) continue;
      const s = stat(id);
      const rms = db(s.rms * r.gain);
      if (rms > -15 || db(s.peak * r.gain) > -3) loud.push(`${id} rms ${rms.toFixed(1)}`);
    }
    expect(loud).toEqual([]);
  });

  it('has a bed for each kind of place the missions use (town, field, night, river, snow)', () => {
    const beds = {
      town: ['snd-crowd-murmur', 'snd-fire-town', 'snd-wind-harbour'],
      field: ['snd-woods-day', 'snd-wheat-rustle', 'snd-woods-evening'],
      night: ['snd-night-hill', 'snd-night-pines', 'snd-camp-night'],
      river: ['snd-brook', 'snd-creek', 'snd-ford-water', 'snd-lap-water'],
      snow: ['snd-sleet-wind', 'snd-creek-ice'],
    };
    for (const [place, list] of Object.entries(beds))
      for (const id of list) {
        const r = getRecipe(id);
        expect(r, `${place}: ${id}`).toBeDefined();
        expect(r!.bus).toBe('ambient');
        expect(r!.seconds).toBeGreaterThanOrEqual(6);
      }
  });
});

describe('J-4 footsteps and repeats', () => {
  const corr = (a: Float32Array, b: Float32Array): number => {
    const n = Math.min(a.length, b.length);
    let ab = 0;
    let aa = 0;
    let bb = 0;
    for (let i = 0; i < n; i++) {
      ab += a[i]! * b[i]!;
      aa += a[i]! * a[i]!;
      bb += b[i]! * b[i]!;
    }
    return Math.abs(ab) / Math.sqrt(aa * bb + 1e-12);
  };

  it('every step surface has takes that differ from one another', () => {
    for (const id of [...SURFACES.map(stepSound), 'snd-wade-step', 'snd-hoof-dirt']) {
      const r = getRecipe(id)!;
      const takes = Array.from({ length: Math.min(4, r.variants ?? 1) }, (_, v) => r.render(SR, v));
      expect(takes.length, id).toBeGreaterThanOrEqual(3);
      for (let i = 0; i < takes.length; i++)
        for (let j = i + 1; j < takes.length; j++)
          expect(corr(takes[i]!, takes[j]!), `${id} ${i}/${j}`).toBeLessThan(0.85);
    }
  });

  it('the surfaces sound different: snow is brighter than mud, stone brighter than wood', () => {
    const z = (id: string): number => stat(id).zcr;
    expect(z('snd-step-snow')).toBeGreaterThan(z('snd-step-mud'));
    expect(z('snd-step-stone')).toBeGreaterThan(z('snd-step-wood'));
  });

  it('repeating things have several takes and a level and pitch spread', () => {
    const lacking: string[] = [];
    for (const id of [
      ...SURFACES.map(stepSound),
      'snd-wade-step',
      'snd-hoof-dirt',
      'snd-hoof-snow',
      'snd-hoof-stone',
      'snd-hoof-wood',
      'snd-oar-stroke',
      'snd-gun-fire',
      'snd-rifle-crack',
      'snd-dog-bark',
      'snd-ui-click',
    ]) {
      const r = getRecipe(id)!;
      if ((r.variants ?? 1) < 2 || (r.jitter ?? 0) <= 0) lacking.push(id);
    }
    expect(lacking).toEqual([]);
  });
});

describe('J-4 weapon sounds', () => {
  const key = [
    'wpn-musket-report',
    'wpn-musket-near',
    'wpn-musket-far',
    'wpn-lock-click',
    'wpn-pan-flash',
    'wpn-misfire-fizz',
    'wpn-misfire-dull',
    'wpn-half-cock',
    'wpn-tear',
    'wpn-pour',
    'wpn-snap',
    'wpn-ram',
    'wpn-scrape',
    'wpn-ready',
    'wpn-impact-body',
    'wpn-impact-ground',
    'wpn-butt-swing',
    'wpn-butt-blow',
  ];

  it('are all distinct from one another (envelope, brightness or length)', () => {
    const stats = new Map(key.map((id) => [id, stat(id)] as const));
    const dup: string[] = [];
    for (let i = 0; i < key.length; i++)
      for (let j = i + 1; j < key.length; j++) {
        const a = stats.get(key[i]!)!;
        const b = stats.get(key[j]!)!;
        let d = 0;
        for (let k = 0; k < a.env.length; k++) d += (a.env[k]! - b.env[k]!) ** 2;
        d = Math.sqrt(d / a.env.length);
        const bright = Math.abs(Math.log(a.zcr / b.zcr));
        const length = Math.abs(Math.log(a.seconds / b.seconds));
        if (d < 0.05 && bright < 0.1 && length < 0.1) dup.push(`${key[i]} ~ ${key[j]}`);
      }
    expect(dup).toEqual([]);
  });

  it('the musket report is the loudest, the far report is duller and quieter than the near one', () => {
    const level = (id: string): number => db(stat(id).peak * getRecipe(id)!.gain);
    const report = level('wpn-musket-report');
    for (const id of key.filter((k) => k !== 'wpn-musket-report'))
      expect(level(id), id).toBeLessThanOrEqual(report + 0.01);
    expect(level('wpn-musket-far')).toBeLessThan(level('wpn-musket-near'));
    expect(db(stat('wpn-musket-far').rms)).toBeLessThan(db(stat('wpn-musket-near').rms) + 3);
    expect(stat('wpn-musket-far').zcr).toBeLessThan(stat('wpn-musket-near').zcr);
  });

  it('volleys and far shots have several takes; the reload steps are quiet', () => {
    for (const id of [
      'snd-volley-regulars',
      'snd-volley-small',
      'snd-volley-heavy',
      'snd-volley-ragged',
      'snd-shot-distant',
      'snd-shot-unseen',
    ])
      expect(getRecipe(id)!.variants ?? 1, id).toBeGreaterThanOrEqual(2);
    for (const id of Object.values(STAGE_SOUNDS))
      expect(getRecipe(id)!.gain, id).toBeLessThanOrEqual(0.85);
    // Reports and volleys are positional and arrive late, like the real thing.
    for (const id of ['wpn-musket-near', 'wpn-musket-far', 'snd-volley-regulars'])
      expect(getRecipe(id)!.travel, id).toBe(true);
  });

  it('keeps the player misfire sounds apart from the report and each other', () => {
    expect(MISFIRE_SOUNDS['flash-in-pan']).not.toBe(MISFIRE_SOUNDS['fail-to-spark']);
    const fizz = stat('wpn-misfire-fizz');
    const dull = stat('wpn-misfire-dull');
    expect(Math.abs(Math.log(fizz.zcr / dull.zcr))).toBeGreaterThan(0.1);
  });
});

describe('J-4 spatial mix', () => {
  it('gives every recipe a sane reference distance, so loud things carry and small ones do not', () => {
    for (const id of SOUND_IDS) {
      const r = getRecipe(id)!;
      expect(r.refDistance, id).toBeGreaterThanOrEqual(1);
      // Thunder, siege guns and the ear ringing are heard across the whole map or not at all.
      const far = /^snd-(thunder|cannon-duel|bombard|shells|ear-ring)/.test(id);
      expect(r.refDistance, id).toBeLessThanOrEqual(far ? 1000 : 150);
    }
    expect(getRecipe('snd-gun-fire')!.refDistance).toBeGreaterThan(
      getRecipe('snd-step-grass')!.refDistance * 4,
    );
    expect(getRecipe('wpn-musket-far')!.refDistance).toBeGreaterThan(
      getRecipe('wpn-musket-report')!.refDistance - 1,
    );
  });

  it('delays gunfire by the speed of sound and the ground-level beds are not delayed', () => {
    for (const id of SOUND_IDS) {
      const r = getRecipe(id)!;
      if (r.bus === 'ambient' && r.seconds >= 6) expect(r.travel ?? false, id).toBe(false);
    }
    expect(getRecipe('snd-gun-fire')!.travel).toBe(true);
  });
});

describe('J-4 Listen panel', () => {
  function build(): { labels: string[]; actions: Map<string, () => void>; played: string[] } {
    const played: string[] = [];
    const backend = {
      unlock: () => true,
      ahead: (m: number) => ({ x: 0, y: 0, z: -m }),
      play: (id: string, o: { position?: unknown }) => {
        played.push(`${id}${o.position ? ' 3D' : ''}`);
        return true;
      },
      tallies: () => ({}),
    } as unknown as AudioBackend;
    const labels: string[] = [];
    const actions = new Map<string, () => void>();
    const c: DebugControls = {
      number: (l) => void labels.push(l),
      toggle: (l) => void labels.push(l),
      button: (l, fn) => {
        labels.push(l);
        actions.set(l, fn);
      },
      text: (l) => void labels.push(l),
      folder: () => c,
    };
    registerListen(c, backend);
    return { labels, actions, played };
  }

  it('names only sounds the library has, with a button for every step surface', () => {
    expect(ids(listenIds()).filter((id) => !getRecipe(id))).toEqual([]);
    const all = new Set(listenIds());
    for (const s of SURFACES) expect(all.has(stepSound(s))).toBe(true);
    expect(all.has('snd-wade-step')).toBe(true);
    for (const id of ['wpn-musket-report', 'wpn-ram', 'wpn-lock-click', 'wpn-half-cock'])
      expect(all.has(id), id).toBe(true);
    for (const g of LISTEN_GROUPS) expect(g.entries.length).toBeGreaterThan(0);
  });

  it('browses every sound in the library, in a fixed order, with no repeats', () => {
    const order = browseOrder();
    expect(order).toHaveLength(SOUND_IDS.length);
    expect(new Set(order).size).toBe(order.length);
  });

  it('plays a button at the ear or ahead, and steps through the library', () => {
    const { actions, played } = build();
    actions.get('musket, yours')!();
    actions.get('musket, 200 m')!();
    expect(played).toEqual(['wpn-musket-report', 'wpn-musket-far 3D']);
    played.length = 0;
    actions.get('play selected')!();
    actions.get('next, then play')!();
    actions.get('previous, then play')!();
    expect(played).toHaveLength(3);
    expect(played[0]).toBe(played[2]);
    expect(played[1]).not.toBe(played[0]);
  });
});
