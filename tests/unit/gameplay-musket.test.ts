import { beforeAll, describe, expect, it } from 'vitest';
import { ControlLocks } from '../../src/core/controls';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { createRng } from '../../src/core/rng';
import { createTestHook } from '../../src/core/test-hook';
import { MissionHost } from '../../src/gameplay/mission/mission-host';
import { Player, type PlayerStateView } from '../../src/gameplay/player/player';
import {
  coneDirection,
  damageScale,
  hitChance,
  levelShot,
} from '../../src/gameplay/weapons/ballistics';
import { Musket, type MusketEvent, type MusketInput } from '../../src/gameplay/weapons/musket';
import {
  FIREARMS,
  LOAD_STAGES,
  MUSKET_TUNING,
  defaultRoundsFor,
} from '../../src/gameplay/weapons/musket-tuning';
import { PlayerMusket, type MusketStateView } from '../../src/gameplay/weapons/player-musket';
import { ProjectileSystem } from '../../src/gameplay/weapons/projectiles';
import { SmokeField } from '../../src/gameplay/weapons/smoke';
import { SLICE_ITEMS } from '../../src/missions/data/registries';
import { A6_ITEMS } from '../../src/missions/data/registries-a6';
import { M16_ITEMS } from '../../src/missions/data/registries-m16';
import type { MissionEvent } from '../../src/missions/runtime-api';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';
import { sampleMission } from './fixtures/sample-mission';
import { stagedMission } from './fixtures/staged-mission';

const DT = 1 / 60;
let rapier: Rapier;
beforeAll(async () => {
  rapier = await loadRapier();
});

const idle = (): MusketInput => ({
  fire: false,
  aim: false,
  reload: false,
  tend: false,
  interrupt: false,
});

/** Steps until `pred` sees an event (or the limit); returns steps taken and all events. */
function run(
  m: Musket,
  steps: number,
  input: Partial<MusketInput> = {},
  firstOnly = true,
): MusketEvent[] {
  const all: MusketEvent[] = [];
  for (let i = 0; i < steps; i++) {
    const inp = { ...idle(), ...(i === 0 || !firstOnly ? input : {}) };
    all.push(...m.step(inp, DT));
  }
  return all;
}

function stepsUntil(m: Musket, type: MusketEvent['type'], max = 6000): number {
  for (let i = 1; i <= max; i++) {
    if (m.step(idle(), DT).some((e) => e.type === type)) return i;
  }
  return -1;
}

describe('musket hit model (weapons-and-tactics.md 6.1 rows 22 to 26, 6.2 note 5)', () => {
  // Rows 23 to 26: single-man hit chance (percent) for a 0.5 m x 1.7 m man.
  const rows: Array<{ row: number; mrad: number; table: Array<[number, number]> }> = [
    {
      row: 23,
      mrad: 8,
      table: [
        [15, 96],
        [25, 79],
        [50, 45],
        [75, 27],
        [100, 17],
        [150, 9],
        [200, 5],
      ],
    },
    {
      row: 24,
      mrad: 12,
      table: [
        [15, 84],
        [25, 59],
        [50, 27],
        [75, 14],
        [100, 9],
        [150, 4],
      ],
    },
    {
      row: 25,
      mrad: 6,
      table: [
        [25, 90],
        [50, 59],
        [75, 40],
        [100, 27],
        [150, 14],
      ],
    },
    {
      row: 26,
      mrad: 3,
      table: [
        [50, 90],
        [75, 73],
        [100, 59],
        [150, 40],
        [200, 27],
      ],
    },
  ];

  for (const r of rows) {
    it(`row ${r.row}: a ${r.mrad} mrad cone hits within 3 points on 10 000 seeded shots`, () => {
      const rng = createRng(`hit-model-${r.row}`);
      const dir = { x: 0, y: 0, z: -1 };
      const out = { x: 0, y: 0, z: 0 };
      for (const [range, pct] of r.table) {
        let hits = 0;
        const n = 10_000;
        for (let i = 0; i < n; i++) {
          coneDirection(rng, dir, r.mrad / 1000, out);
          // Straight line to the target plane at -range (drop is aimed off, as in the table).
          const t = range / -out.z;
          if (Math.abs(out.x * t) <= 0.25 && Math.abs(out.y * t) <= 0.85) hits++;
        }
        const got = (hits / n) * 100;
        expect(Math.abs(got - pct), `${range} m: ${got.toFixed(1)} vs ${pct}`).toBeLessThanOrEqual(
          3,
        );
        expect(Math.abs(hitChance(r.mrad / 1000, range) * 100 - pct)).toBeLessThanOrEqual(1.5);
      }
    });
  }

  it('the cone is isotropic around any aim direction', () => {
    const rng = createRng('iso');
    const d = { x: Math.SQRT1_2, y: 0.5, z: -0.5 };
    const l = Math.hypot(d.x, d.y, d.z);
    const dir = { x: d.x / l, y: d.y / l, z: d.z / l };
    let sum = 0;
    let sum2 = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) {
      const o = coneDirection(rng, dir, 0.01);
      const dot = o.x * dir.x + o.y * dir.y + o.z * dir.z;
      const ang = Math.acos(Math.min(1, dot));
      sum += ang;
      sum2 += ang * ang;
    }
    // Rayleigh: mean angle sigma sqrt(pi/2), mean square 2 sigma^2.
    expect(sum / n).toBeCloseTo(0.01 * Math.sqrt(Math.PI / 2), 3);
    expect(Math.sqrt(sum2 / n / 2)).toBeCloseTo(0.01, 3);
  });
});

describe('musket ballistics (row 21, 1.2; row 29)', () => {
  it('400 m/s at the muzzle, about 285 at 100 m, 0.3 s and 0.4 m of drop', () => {
    const at24 = levelShot(24);
    const at100 = levelShot(100);
    // About 2.5 m/s lost per metre while supersonic (Graz, 1.2).
    expect((400 - at24.speed) / 24).toBeGreaterThan(2);
    expect((400 - at24.speed) / 24).toBeLessThan(2.8);
    expect(at100.speed).toBeGreaterThan(280);
    expect(at100.speed).toBeLessThan(291);
    expect(at100.seconds).toBeGreaterThan(0.26);
    expect(at100.seconds).toBeLessThan(0.33);
    // CALC 0.36 m; Harrington's replica 0.46 m (18 in at 100 yd).
    expect(at100.drop).toBeGreaterThan(0.33);
    expect(at100.drop).toBeLessThan(0.48);
  });

  it('damage falls with range as row 29', () => {
    const table: Array<[number, number]> = [
      [5, 1],
      [10, 1],
      [25, 0.86],
      [50, 0.68],
      [75, 0.53],
      [100, 0.42],
      [150, 0.26],
      [200, 0.16],
    ];
    for (const [r, v] of table) expect(damageScale(r)).toBeCloseTo(v, 1);
  });

  it('balls hit after their flight time and the hit is reported then (S-40)', () => {
    // A wall at z = -100 (fake caster).
    const ps = new ProjectileSystem((o, d, max) => {
      if (d.z >= 0) return null;
      const t = (-100 - o.z) / d.z;
      return t >= 0 && t <= max ? { distance: t, handle: 7 } : null;
    });
    ps.fire({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }, 400);
    let step = 0;
    let impacts: ReturnType<typeof ps.step> = [];
    while (impacts.length === 0 && step < 200) {
      impacts = ps.step(DT);
      step++;
    }
    expect(impacts).toHaveLength(1);
    const hit = impacts[0]!;
    expect(hit.handle).toBe(7);
    expect(hit.point.z).toBeCloseTo(-100, 3);
    expect(hit.range).toBeCloseTo(100, 0);
    expect(hit.seconds).toBeGreaterThan(0.26);
    expect(hit.seconds).toBeLessThan(0.33);
    expect(step).toBe(Math.ceil(hit.seconds / DT));
    expect(ps.active).toBe(0);
  });

  it('balls that strike nothing expire', () => {
    const ps = new ProjectileSystem(() => null);
    ps.fire({ x: 0, y: 100, z: 0 }, { x: 0, y: 0.2, z: -1 }, 400);
    for (let i = 0; i < 400; i++) ps.step(DT);
    expect(ps.active).toBe(0);
    expect(ps.stats.expired).toBe(1);
  });
});

describe('musket state machine', () => {
  const tuning = MUSKET_TUNING;

  it('reloads in 9.8 s (R1 to R9), so with make ready and aim the cycle is 12 s (row 1)', () => {
    const drill = LOAD_STAGES.reduce((s, st) => s + st.seconds, 0);
    expect(drill).toBeCloseTo(9.8, 6);
    expect(drill + tuning.makeReadySeconds + 1.3).toBeCloseTo(12, 6);

    const m = new Musket(createRng('reload'), { rounds: 20, loaded: false });
    m.cock = 'down';
    const ev = run(m, 1, { reload: true });
    expect(ev[0]).toEqual({ type: 'stage', stage: 'half-cock', seconds: 1 });
    const steps = stepsUntil(m, 'reload-done');
    expect((steps + 1) * DT).toBeCloseTo(9.8, 1);
    expect(m.loaded).toBe(true);
    expect(m.cock).toBe('half');
    expect(m.rounds).toBe(19);
  });

  it('difficulty scales the drill (x0.85 / x1.2) and fouling slows the ram', () => {
    const story = new Musket(createRng('s'), { rounds: 5, loaded: false, difficulty: 'story' });
    expect(story.stageDuration('ram')).toBeCloseTo(1.9 * 0.85, 6);
    const vet = new Musket(createRng('v'), { rounds: 5, loaded: false, difficulty: 'veteran' });
    expect(vet.stageDuration('charge')).toBeCloseTo(1.4 * 1.2, 6);
    vet.difficulty = 'standard';
    vet.shotsSinceClean = 10;
    expect(vet.stageDuration('ram')).toBeCloseTo(1.9 + 1, 6);
    vet.shotsSinceClean = 40;
    expect(vet.stageDuration('ram')).toBeCloseTo(1.9 + 3, 6);
    vet.context.weather = 'snow';
    expect(vet.stageDuration('cast-about')).toBeCloseTo(0.7 * 1.2, 6);
  });

  it('a trigger pull at half cock makes ready, then fires after the lock time', () => {
    const m = new Musket(createRng('fire'), { rounds: 20, tuning: { misfireBase: zero() } });
    const ev = run(m, 1, { fire: true });
    expect(ev).toEqual([]);
    expect(m.phase).toBe('make-ready');
    const cocked = stepsUntil(m, 'cocked');
    expect(cocked * DT + DT).toBeCloseTo(0.9, 1);
    expect(m.phase).toBe('lock');
    const shot = stepsUntil(m, 'shot');
    expect(shot * DT).toBeCloseTo(0.07, 1);
    expect(m.loaded).toBe(false);
    expect(m.cock).toBe('down');
    expect(m.shots).toBe(1);
  });

  it('raising the piece cocks it, so the trigger then fires at once', () => {
    const m = new Musket(createRng('aim'), { rounds: 20, tuning: { misfireBase: zero() } });
    run(m, 70, { aim: true }, false);
    expect(m.cock).toBe('full');
    expect(m.aim).toBe(1);
    const ev = run(m, 1, { aim: true, fire: true });
    expect(ev.map((e) => e.type)).toEqual(['pan-flash']);
    const shot = run(m, 6, { aim: true }, false).find((e) => e.type === 'shot');
    expect(shot).toMatchObject({ type: 'shot', hangfire: false });
    expect((shot as { sigmaRad: number }).sigmaRad).toBeCloseTo(0.006, 6);
  });

  it('aim cone modifiers follow row 22', () => {
    const m = new Musket(createRng('cone'), { rounds: 1 });
    m.aim = 1;
    expect(m.coneSigma() * 1000).toBeCloseTo(6, 6);
    m.context.crouched = true;
    expect(m.coneSigma() * 1000).toBeCloseTo(4.5, 6);
    m.context.crouched = false;
    m.context.speed = 2;
    expect(m.coneSigma() * 1000).toBeCloseTo(12, 6);
    m.context.speed = 0;
    m.context.inSmoke = true;
    expect(m.coneSigma() * 1000).toBeCloseTo(9, 6);
    m.context.inSmoke = false;
    m.aim = 0;
    expect(m.coneSigma() * 1000).toBeCloseTo(6 * tuning.coneHip, 6);
    m.aim = 1;
    m.difficulty = 'story';
    expect(m.coneSigma() * 1000).toBeCloseTo(3.6, 6);
    m.difficulty = 'veteran';
    expect(m.coneSigma() * 1000).toBeCloseTo(7.8, 6);
  });

  it('misfire chance: base, fouling, flint wear, weather, covered lock and the cap (rows 11 to 18)', () => {
    const m = new Musket(createRng('mf'), { rounds: 1 });
    expect(m.misfireParts().chance).toBeCloseTo(0.05, 9);
    m.shotsSinceClean = 13;
    expect(m.misfireParts().fouling).toBeCloseTo(0.03, 9);
    m.shotsSinceClean = 50;
    expect(m.misfireParts().fouling).toBeCloseTo(0.08, 9);
    m.shotsSinceClean = 0;
    m.flintShots = 30;
    expect(m.misfireParts().chance).toBeCloseTo(0.15, 9);
    m.flintShots = 0;
    m.context.weather = 'rain';
    expect(m.misfireParts().chance).toBeCloseTo(0.1, 9);
    m.context.weather = 'storm';
    expect(m.misfireParts().chance).toBeCloseTo(0.15, 9);
    m.context.coveredLock = true;
    expect(m.misfireParts().chance).toBeCloseTo(0.075, 9);
    m.context.coveredLock = false;
    m.context.windy = true;
    m.flintShots = 40;
    m.shotsSinceClean = 30;
    expect(m.misfireParts().chance).toBe(0.5);
  });

  it('splits misfires 55 / 35 / 10 (row 19)', () => {
    const counts = { 'flash-in-pan': 0, 'fail-to-spark': 0, hangfire: 0 };
    const m = new Musket(createRng('split'), { rounds: 0, tuning: { misfireBase: one() } });
    for (let i = 0; i < 4000; i++) {
      m.setLoaded(true);
      m.cock = 'full';
      const ev = m.step({ ...idle(), fire: true }, DT);
      const mf = ev.find((e) => e.type === 'misfire');
      if (mf && mf.type === 'misfire') counts[mf.kind]++;
    }
    // misfireBase 1 hits the 50 percent cap (row 17).
    const total = counts['flash-in-pan'] + counts['fail-to-spark'] + counts.hangfire;
    expect(total / 4000).toBeCloseTo(0.5, 1);
    expect(counts['flash-in-pan'] / total).toBeCloseTo(0.55, 1);
    expect(counts['fail-to-spark'] / total).toBeCloseTo(0.35, 1);
    expect(counts.hangfire / total).toBeCloseTo(0.1, 1);
  });

  it('a flash in the pan keeps the charge: pick the vent, reprime, shut, no cartridge used', () => {
    const m = new Musket(createRng('fip'), { rounds: 10, tuning: { misfireBase: one() } });
    m.cock = 'full';
    // Find a seed step that gives a flash in the pan.
    let kind = '';
    for (let i = 0; i < 50 && kind !== 'flash-in-pan'; i++) {
      m.setLoaded(true);
      m.cock = 'full';
      const mf = m.step({ ...idle(), fire: true }, DT).find((e) => e.type === 'misfire');
      kind = mf && mf.type === 'misfire' ? mf.kind : '';
    }
    expect(kind).toBe('flash-in-pan');
    expect(m.charged && m.seated && !m.primed).toBe(true);
    const ev = run(m, 1, { reload: true });
    expect(ev[0]).toMatchObject({ stage: 'half-cock' });
    expect(m.snapshot().plan).toEqual(['half-cock', 'pick-vent', 'prime', 'shut-pan']);
    stepsUntil(m, 'reload-done');
    expect(m.loaded).toBe(true);
    expect(m.rounds).toBe(10);
    expect(m.shotsSinceClean).toBe(0);
  });

  it('after three misfires on one charge the charge is drawn and the gun loaded again', () => {
    const m = new Musket(createRng('draw'), { rounds: 10, tuning: { misfireBase: one() } });
    m.consecutiveMisfires = 3;
    m.primed = false;
    m.cock = 'down';
    run(m, 1, { reload: true });
    expect(m.snapshot().plan).toEqual([
      'half-cock',
      'draw-charge',
      'handle-cartridge',
      'prime',
      'shut-pan',
      'cast-about',
      'charge',
      'draw-rammer',
      'ram',
      'return-rammer',
    ]);
    stepsUntil(m, 'reload-done');
    expect(m.loaded).toBe(true);
    expect(m.consecutiveMisfires).toBe(0);
    expect(m.rounds).toBe(9);
  });

  it('interrupts keep durable progress: cartridge in hand, shut pan, powder down', () => {
    const m = new Musket(createRng('int'), { rounds: 10, loaded: false });
    m.cock = 'down';
    run(m, 1, { reload: true });
    // Into "prime" (1.0 + 1.4 s done = handle-cartridge complete), then break off.
    run(m, Math.round(2.9 / DT));
    expect(m.stage).toBe('prime');
    let ev = run(m, 1, { interrupt: true });
    expect(ev).toEqual([{ type: 'interrupted', stage: 'prime', spilled: false }]);
    expect(m.cartridgeInHand).toBe(true);
    expect(m.rounds).toBe(9);
    // Resume: no new cartridge, no half-cock.
    run(m, 1, { reload: true });
    expect(m.snapshot().plan[0]).toBe('prime');
    // Prime done, shut-pan in progress: the pan spills on interrupt.
    run(m, Math.round(1.2 / DT));
    expect(m.stage).toBe('shut-pan');
    ev = run(m, 1, { interrupt: true });
    expect(ev).toEqual([{ type: 'interrupted', stage: 'shut-pan', spilled: true }]);
    expect(m.primed).toBe(false);
    // Resume through charge, break off in the ram: only the rammer work is redone.
    run(m, 1, { reload: true });
    expect(m.snapshot().plan[0]).toBe('prime');
    run(m, Math.round((1 + 0.6 + 0.7 + 1.4 + 0.9 + 0.5) / DT));
    expect(m.stage).toBe('ram');
    run(m, 1, { interrupt: true });
    expect(m.charged && m.primed && !m.seated).toBe(true);
    run(m, 1, { reload: true });
    expect(m.snapshot().plan).toEqual(['draw-rammer', 'ram', 'return-rammer']);
    stepsUntil(m, 'reload-done');
    expect(m.loaded).toBe(true);
    expect(m.rounds).toBe(9);
  });

  it('raising the piece breaks off a reload; holding aim does not', () => {
    const m = new Musket(createRng('aimint'), { rounds: 3, loaded: false });
    run(m, 1, { reload: true });
    run(m, 10);
    const ev = run(m, 1, { aim: true });
    expect(ev[0]?.type).toBe('interrupted');
  });

  it('an empty box refuses a reload; tend picks the vent and changes a worn flint', () => {
    const m = new Musket(createRng('empty'), { rounds: 0, loaded: false });
    expect(run(m, 1, { reload: true })).toEqual([{ type: 'no-rounds' }]);
    expect(run(m, 1, { fire: true })).toEqual([{ type: 'empty' }]);
    m.flintShots = 31;
    m.shotsSinceClean = 15;
    run(m, 1, { tend: true });
    expect(m.snapshot().plan).toEqual(['pick-vent', 'change-flint']);
    const steps = stepsUntil(m, 'reload-done');
    expect((steps + 1) * DT).toBeCloseTo(24, 1);
    expect(m.flintShots).toBe(0);
    expect(m.shotsSinceClean).toBe(0);
  });

  it('is deterministic for a seed', () => {
    const play = (): string => {
      const m = new Musket(createRng('det'), { rounds: 30, tuning: { misfireBase: v(0.3) } });
      const log: string[] = [];
      for (let i = 0; i < 4000; i++) {
        const inp = idle();
        if (i % 50 === 0) inp.fire = true;
        if (i % 50 === 25) inp.reload = true;
        for (const e of m.step(inp, DT)) log.push(`${i}:${e.type}`);
      }
      return log.join(',');
    };
    expect(play()).toBe(play());
  });
});

describe('smoke (5.2)', () => {
  it('grows to 1.5 m at 1 s and 3 m at 4 s, lingers by weather, and dims sight', () => {
    const f = new SmokeField(createRng('smoke'));
    const p = f.spawn('muzzle', { x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 });
    expect(p.life).toBeGreaterThanOrEqual(20);
    expect(p.life).toBeLessThanOrEqual(40);
    for (let i = 0; i < 60; i++) f.step(DT);
    expect(f.radius(p)).toBeCloseTo(1.5, 1);
    for (let i = 0; i < 180; i++) f.step(DT);
    expect(f.radius(p)).toBeCloseTo(3, 1);
    expect(f.densityAt(p)).toBeGreaterThan(0.1);
    expect(
      f.lineVisibility({ x: p.x - 10, y: p.y, z: p.z }, { x: p.x + 10, y: p.y, z: p.z }),
    ).toBeLessThan(0.5);
    expect(f.lineVisibility({ x: 50, y: 50, z: 50 }, { x: 60, y: 50, z: 50 })).toBe(1);

    f.weather = 'rain';
    expect(f.spawn('muzzle', { x: 0, y: 0, z: 0 }).life).toBeLessThanOrEqual(15);
    f.weather = 'clear';
    f.windX = f.windZ = 0;
    expect(f.spawn('muzzle', { x: 0, y: 0, z: 0 }).life).toBeGreaterThanOrEqual(60);
    for (let i = 0; i < 100; i++) f.spawn('pan', { x: 0, y: 0, z: 0 });
    expect(f.puffs.length).toBe(f.tuning.maxPuffs);
  });
});

describe('item ids and mission rounds', () => {
  it('every firearm id is in an item registry, and defaults follow row 40', () => {
    const items: readonly string[] = [...SLICE_ITEMS, ...A6_ITEMS, ...M16_ITEMS];
    for (const id of Object.keys(FIREARMS)) expect(items).toContain(id);
    expect(defaultRoundsFor(['militia-musket', 'cartridge-box'])).toBe(20);
    expect(defaultRoundsFor(['brown-bess-short', 'bayonet'])).toBe(36);
    expect(defaultRoundsFor([])).toBe(20);
  });
});

describe('control locks (ADR 0012 S-41)', () => {
  it('combines locks from several sources', () => {
    const c = new ControlLocks();
    expect(c.moveLocked || c.fireLocked || c.interactLocked || c.lookLocked).toBe(false);
    c.set('mission', { move: true, fire: true, interact: true });
    c.set('menu', { look: true });
    expect(c.view()).toEqual({
      move: true,
      fire: true,
      interact: true,
      look: true,
      pointer: false,
      sources: ['mission', 'menu'],
    });
    c.set('menu', null);
    expect(c.lookLocked).toBe(false);
    c.set('mission', null);
    expect(c.moveLocked).toBe(false);
  });
});

describe('player and musket on the engine', () => {
  function setup() {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 200, hy: 0.5, hz: 200, groups: CollisionGroups.terrain });
    // A target post 50 m north and a wall behind it.
    const post = p.addCapsule(0, 1.5, -50, 0.6, 0.3);
    p.addBox({ x: 0, y: 2, z: -80, hx: 20, hy: 3, hz: 0.5 });
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    const musket = new PlayerMusket(e, p, player);
    musket.targets.set(post.handle, 'post');
    musket.attach();
    const events: MissionEvent[] = [];
    e.bus.on('mission.event', (ev) => events.push(ev));
    return { e, player, musket, hook: createTestHook(e), events };
  }
  const pv = (e: Engine): PlayerStateView => e.state().sections.player as PlayerStateView;
  const mv = (e: Engine): MusketStateView => e.state().sections.musket as MusketStateView;

  it('fires through the test hook: shotFired now, shotHit when the ball lands', () => {
    const { e, hook, events } = setup();
    hook.step(30);
    hook.musket.set({ misfireBase: 0, difficulty: 'story' });
    hook.musket.aim(true);
    hook.step(70); // raise + make ready
    expect(mv(e).cock).toBe('full');
    hook.musket.fire();
    hook.step(6); // lock time
    expect(events.filter((x) => x.type === 'shotFired')).toHaveLength(1);
    expect(mv(e).ballsInFlight).toBe(1);
    expect(mv(e).smokePuffs).toBeGreaterThanOrEqual(2); // pan + muzzle
    hook.step(12); // 50 m in about 0.14 s
    const last = mv(e).lastShot!;
    expect(last.result).toMatch(/hit|struck/);
    expect(last.range).toBeGreaterThan(48);
    const hits = events.filter((x) => x.type === 'shotHit');
    expect(hits.length).toBe(last.result === 'hit' ? 1 : 0);
    expect(mv(e).rounds).toBe(20);
    // Reload consumes a cartridge and reports the count.
    hook.musket.aim(false);
    hook.musket.reload();
    hook.step(Math.round(10 / DT));
    expect(mv(e).loaded).toBe(true);
    expect(events.filter((x) => x.type === 'rounds').at(-1)).toEqual({
      type: 'rounds',
      rounds: 19,
    });
  });

  it('the mission rounds command sets the count', () => {
    const { e, hook, events } = setup();
    hook.command('player.setRounds', 36);
    hook.step(1);
    expect(mv(e).rounds).toBe(36);
    expect(events.at(-1)).toEqual({ type: 'rounds', rounds: 36 });
  });

  it('a lock stops movement, firing and interact, and keeps look free (S-41)', () => {
    const { e, hook, events } = setup();
    hook.step(30);
    const interacts: unknown[] = [];
    e.bus.on('player.interact', (x) => interacts.push(x));
    e.controls.set('mission', { move: true, fire: true, interact: true, look: false });
    const z0 = pv(e).pos[2];
    hook.input([{ steps: 60, move: [0, 1], look: [0.5, 0], hold: ['run', 'interact', 'fire'] }]);
    hook.musket.fire();
    hook.step(60);
    expect(pv(e).pos[2]).toBeCloseTo(z0, 2);
    expect(pv(e).heading).toBeCloseTo(30, 1);
    expect(pv(e).locks.move).toBe(true);
    expect(interacts).toHaveLength(0);
    expect(mv(e).shots).toBe(0);
    expect(mv(e).phase).toBe('idle');
    expect(events.filter((x) => x.type === 'shotFired')).toHaveLength(0);
    // Released: the same input moves, fires (makes ready first) and interacts.
    e.controls.set('mission', null);
    hook.musket.set({ misfireBase: 0 });
    // Keys held through the hold do not fire on release; a fresh press does.
    hook.input([
      { steps: 1 },
      { steps: 2, hold: ['interact', 'fire'] },
      { steps: 90, move: [0, 1] },
    ]);
    hook.step(93);
    expect(pv(e).pos[2]).toBeLessThan(z0 - 1);
    expect(interacts).toHaveLength(1);
    expect(mv(e).shots).toBe(1);
  });

  it('look locks too while a lock says so', () => {
    const { e, hook } = setup();
    e.controls.set('cutscene', { move: true, look: true });
    hook.input([{ steps: 10, look: [1, 0] }]);
    hook.step(10);
    expect(pv(e).heading).toBe(0);
  });
});

describe('mission host input lock (S-41)', () => {
  const makeEngine = (): Engine =>
    new Engine({ flags: parseFlags('?test=1', () => 'seed-x'), scheduler: null });

  it('locks during the intro cutscene (with look) and frees control after it', () => {
    const engine = makeEngine();
    const host = new MissionHost(engine, sampleMission());
    host.start();
    engine.step(1);
    expect(engine.controls.view()).toMatchObject({
      move: true,
      fire: true,
      interact: true,
      look: true,
    });
    engine.step(20 * 60);
    expect(engine.controls.moveLocked).toBe(false);
    expect(engine.controls.lookLocked).toBe(false);
    host.dispose();
    expect(engine.controls.sources()).toEqual([]);
  });

  it('locks for a stage load and its card with look free, then releases', () => {
    const engine = makeEngine();
    const host = new MissionHost(engine, stagedMission(), { skipIntro: true });
    host.start();
    engine.step(2);
    expect(engine.controls.moveLocked).toBe(false);
    host.push({ type: 'interact', target: 'friend' });
    engine.step(2);
    expect(host.runtime.holdCount).toBeGreaterThan(0);
    expect(engine.controls.view()).toMatchObject({ move: true, fire: true, look: false });
    let n = 0;
    while (host.runtime.holdCount > 0 && n++ < 3600) engine.step(1);
    expect(n).toBeLessThan(3600);
    expect(engine.controls.moveLocked).toBe(false);
  });

  it('no mission, no lock; the host passes the musket default as defaultRounds', () => {
    const engine = makeEngine();
    expect(engine.controls.moveLocked).toBe(false);
    const def = sampleMission();
    def.role.loadout = ['brown-bess-long'];
    const host = new MissionHost(engine, def, { skipIntro: true });
    host.start();
    expect(host.runtime.state().facts.rounds).toBe(36);
  });
});

function zero(): Record<'story' | 'standard' | 'veteran', number> {
  return v(0);
}
function one(): Record<'story' | 'standard' | 'veteran', number> {
  return v(1);
}
function v(x: number): Record<'story' | 'standard' | 'veteran', number> {
  return { story: x, standard: x, veteran: x };
}

describe('mission host captions option (UI-01)', () => {
  it('sends dialogue lines to `captions`, keeps the stub world, and completes dialogueDone', async () => {
    const { Deferred } = await import('../../src/missions/deferred');
    const engine = new Engine({ flags: parseFlags('?test=1', () => 'seed-x'), scheduler: null });
    const def = sampleMission();
    def.triggers.push(
      {
        id: 'tr-say',
        when: { kind: 'interact', target: 'friend' },
        do: [{ do: 'playDialogue', dialogue: 'd-intro' }],
      },
      {
        id: 'tr-heard',
        when: { kind: 'dialogueDone', dialogue: 'd-intro' },
        do: [{ do: 'setFlag', flag: 'heard', value: true }],
      },
    );
    const shown: string[][] = [];
    let finish: () => void = () => {};
    const host = new MissionHost(engine, def, {
      skipIntro: true,
      captions: (lines) => {
        shown.push(lines.map((l) => l.text));
        const d = new Deferred<void>();
        finish = () => d.resolve();
        return d;
      },
    });
    host.start();
    engine.step(1);
    host.push({ type: 'interact', target: 'friend' });
    engine.step(2);
    expect(shown).toEqual([['The signal is lit. Ride now.', 'I am going.']]);
    // The stub world did not get the dialogue, but still serves the rest.
    expect(host.stub?.calls().some((c) => c.includes('playDialogue'))).toBe(false);
    expect(host.stub?.calls().length).toBeGreaterThan(0);
    engine.step(600);
    expect(host.runtime.state().flags['heard']).toBeUndefined();
    finish();
    engine.step(2);
    expect(host.runtime.state().flags['heard']).toBe(true);
    expect(host.runtime.state().facts.dialoguesDone).toContain('d-intro');
  });
});
