import { beforeAll, describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { createTestHook } from '../../src/core/test-hook';
import { registerMissionCommands } from '../../src/gameplay/mission/commands';
import { BOAT_SYSTEM_KEY } from '../../src/gameplay/mission/mission-host';
import type { CheckpointData } from '../../src/missions/runtime-api';
import { sampleMission } from './fixtures/sample-mission';
import {
  BOAT_PROFILES,
  boatProfile,
  SIGHT_RADIUS,
  speedOfSound,
  audibleWeatherFactor,
} from '../../src/gameplay/boat/boat-profiles';
import { BoatDetection } from '../../src/gameplay/boat/boat-detection';
import {
  ARRIVE_MARGIN,
  BoatSim,
  NO_INTENT,
  waveHeight,
  type BoatIntent,
} from '../../src/gameplay/boat/boat-sim';
import { BOAT_LOCK, BoatSystem, type BoatStateView } from '../../src/gameplay/boat/boat-system';
import { oarAngles } from '../../src/gameplay/boat/boat-view';
import { CorridorSpline, headingOf } from '../../src/gameplay/boat/spline';
import { FirstPersonCameraRig } from '../../src/gameplay/player/camera-rig';
import { Player } from '../../src/gameplay/player/player';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';

const DT = 1 / 60;
const STRAIGHT = [
  { x: 0, z: 0 },
  { x: 0, z: -1000 },
];
/** M10's boat route from the mission data (p-boat-route, M1 crop coordinates). */
const M10_ROUTE = [
  { x: 640, z: 560 },
  { x: 600, z: 650 },
  { x: 520, z: 750 },
  { x: 430, z: 850 },
  { x: 330, z: 910 },
  { x: 280, z: 930 },
];

function run(sim: BoatSim, seconds: number, intent: Partial<BoatIntent> = {}): void {
  const it = { ...NO_INTENT, ...intent };
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    sim.step(it, DT);
    it.paceUp = it.paceDown = false;
  }
}

function skiff(points = STRAIGHT): BoatSim {
  return new BoatSim(new CorridorSpline(points), boatProfile('skiff-m10'));
}

describe('corridor spline', () => {
  it('measures a straight line exactly and heads along it', () => {
    const sp = new CorridorSpline(STRAIGHT);
    expect(sp.length).toBeCloseTo(1000, 6);
    const p = sp.sample(250);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.z).toBeCloseTo(-250, 6);
    expect(p.heading).toBeCloseTo(0, 6); // north
    // Offset + is right of travel: east when heading north.
    expect(sp.at(100, 5).x).toBeCloseTo(5, 6);
  });

  it('passes through every point and projects back to (s, offset)', () => {
    const sp = new CorridorSpline(M10_ROUTE);
    // Chord sum is a lower bound for the arc length; the curve stays close to it.
    let chord = 0;
    for (let i = 1; i < M10_ROUTE.length; i++)
      chord += Math.hypot(
        M10_ROUTE[i]!.x - M10_ROUTE[i - 1]!.x,
        M10_ROUTE[i]!.z - M10_ROUTE[i - 1]!.z,
      );
    expect(sp.length).toBeGreaterThanOrEqual(chord - 1e-6);
    expect(sp.length).toBeLessThan(chord * 1.03);
    for (const pt of M10_ROUTE) {
      const pr = sp.project(pt.x, pt.z);
      expect(Math.abs(pr.offset)).toBeLessThan(1e-6);
    }
    const q = sp.at(300, -12);
    const back = sp.project(q.x, q.z);
    expect(back.s).toBeCloseTo(300, 1);
    expect(back.offset).toBeCloseTo(-12, 1);
  });

  it('rejects degenerate routes and gives ADR headings', () => {
    expect(() => new CorridorSpline([{ x: 1, z: 1 }])).toThrow(RangeError);
    expect(
      () =>
        new CorridorSpline([
          { x: 1, z: 1 },
          { x: 1, z: 1 },
        ]),
    ).toThrow(RangeError);
    expect(headingOf(1, 0)).toBeCloseTo(Math.PI / 2, 9); // east
    expect(headingOf(0, 1)).toBeCloseTo(Math.PI, 9); // south
  });
});

describe('boat profiles (naval-war.md §1 at real x 1.4, ADR 0012 S-59)', () => {
  it('has the M10 and M14 game paces and the shared timers', () => {
    const m10 = BOAT_PROFILES['skiff-m10']!;
    expect([m10.slow, m10.steady, m10.hard]).toEqual([1, 2, 3]);
    const m14 = BOAT_PROFILES['troop-boat-m14']!;
    expect([m14.slow, m14.steady, m14.hard]).toEqual([0.7, 1.3, 2]);
    for (const p of [m10, m14]) {
      expect(p.accelSeconds).toBe(4);
      expect(p.stopSeconds).toBe(3);
      expect(p.hardSeconds).toBe(60);
      expect(p.recoverSeconds).toBe(20);
      expect(p.maxOffset).toBe(20);
      expect(p.holdLowDrift).toBe(0.3);
      expect(p.holdLowSight).toBe(0.5);
      expect(p.audible).toMatchObject({ low: 10, slow: 30, steady: 70, hard: 150 });
    }
  });

  it('has the sight radii, rain factor and speed of sound', () => {
    expect(SIGHT_RADIUS.clear).toBe(150);
    expect(SIGHT_RADIUS.rain).toBe(40);
    expect(SIGHT_RADIUS.fog).toBe(5);
    expect(audibleWeatherFactor('rain')).toBe(0.3);
    expect(audibleWeatherFactor('fog')).toBe(1);
    expect(speedOfSound(8)).toBeCloseTo(336.1, 1);
    expect(speedOfSound(18)).toBeCloseTo(342.2, 1);
  });

  it('overrides one field per boarding and refuses unknown ids', () => {
    const p = boatProfile('skiff-m10', { steady: 1.5, audible: { steady: 60 } as never });
    expect(p.steady).toBe(1.5);
    expect(p.audible.steady).toBe(60);
    expect(p.audible.hard).toBe(150);
    expect(BOAT_PROFILES['skiff-m10']!.steady).toBe(2);
    expect(() => boatProfile('galleon')).toThrow(RangeError);
  });
});

describe('boat sim', () => {
  it('reaches steady in about 4 s and stops in about 3 s', () => {
    const sim = skiff();
    run(sim, DT, { paceUp: true }); // rest -> slow
    run(sim, DT, { paceUp: true }); // slow -> steady
    expect(sim.state.gear).toBe('steady');
    run(sim, 3.9);
    expect(sim.state.speed).toBeLessThan(2);
    run(sim, 0.2);
    expect(sim.state.speed).toBeCloseTo(2, 6);
    sim.setGear('rest');
    run(sim, 2.9);
    expect(sim.state.speed).toBeGreaterThan(0);
    run(sim, 0.2);
    expect(sim.state.speed).toBe(0);
  });

  it('steps orders through back, rest, slow, steady, hard and clamps at the ends', () => {
    const sim = skiff();
    const order: string[] = [];
    for (let i = 0; i < 5; i++) {
      run(sim, DT, { paceUp: true });
      order.push(sim.state.gear);
    }
    expect(order).toEqual(['slow', 'steady', 'hard', 'hard', 'hard']);
    for (let i = 0; i < 6; i++) run(sim, DT, { paceDown: true });
    expect(sim.state.gear).toBe('back');
    run(sim, 6);
    expect(sim.state.speed).toBe(0); // at s = 0 it cannot back further
    expect(sim.state.s).toBe(0);
  });

  it('pulls hard for 60 s, holds at steady for 20 s, then can pull hard again', () => {
    const sim = skiff();
    run(sim, 59.9, { hard: true });
    expect(sim.state.effective).toBe('hard');
    expect(sim.state.speed).toBeCloseTo(3, 6);
    let exhausted = false;
    for (let i = 0; i < 12; i++) {
      const ev = sim.step({ ...NO_INTENT, hard: true }, DT);
      exhausted = exhausted || ev.exhausted;
    }
    expect(exhausted).toBe(true);
    expect(sim.state.effective).toBe('steady');
    run(sim, 19.8, { hard: true });
    expect(sim.state.effective).toBe('steady');
    expect(sim.state.speed).toBeCloseTo(2, 6);
    run(sim, 0.3, { hard: true });
    expect(sim.state.effective).toBe('hard');
    expect(sim.state.hardLeft).toBeGreaterThan(59);
  });

  it('refills unused endurance at hard / recover per second', () => {
    const sim = skiff();
    run(sim, 30, { hard: true });
    expect(sim.state.hardLeft).toBeCloseTo(30, 1);
    run(sim, 5); // rest: +15 s
    expect(sim.state.hardLeft).toBeCloseTo(45, 1);
    run(sim, 10);
    expect(sim.state.hardLeft).toBe(60);
  });

  it('steers up to the 20 m corridor edge and no further', () => {
    const sim = skiff();
    sim.setGear('steady');
    run(sim, 60, { steer: 1 });
    expect(sim.state.offset).toBe(20);
    run(sim, 80, { steer: -1 });
    expect(sim.state.offset).toBe(-20);
    // Under way the crab limit applies: 25 degrees at 2 m/s is about 0.93 m/s sideways.
    const s2 = skiff();
    s2.setGear('steady');
    run(s2, 6);
    run(s2, 3, { steer: 1 });
    expect(s2.state.lateral).toBeCloseTo(2 * Math.tan((25 * Math.PI) / 180), 3);
  });

  it('holds low: drifts at 0.3 m/s, no steering, quiet, harder to see', () => {
    const sim = skiff();
    sim.setGear('hard');
    run(sim, 5);
    run(sim, 6, { low: true, steer: 1 });
    expect(sim.state.speed).toBeCloseTo(0.3, 6);
    expect(sim.noise).toBe('low');
    expect(sim.audibleRadius()).toBe(10);
    expect(sim.sightRadius()).toBe(75);
    const off = sim.state.offset;
    run(sim, 2, { low: true, steer: 1 });
    expect(sim.state.offset).toBeCloseTo(off, 6);
    // Shipped oars do not stroke and hard endurance is not spent.
    const strokes = sim.state.stroke;
    const left = sim.state.hardLeft;
    run(sim, 2, { low: true, hard: true });
    expect(sim.state.stroke).toBe(strokes);
    expect(sim.state.hardLeft).toBeGreaterThanOrEqual(left);
  });

  it('gives audible radii by pace and cuts them in rain', () => {
    const sim = skiff();
    const radius = (gear: 'rest' | 'slow' | 'steady' | 'hard'): number => {
      sim.setGear(gear);
      run(sim, DT);
      return sim.audibleRadius();
    };
    expect([radius('rest'), radius('slow'), radius('steady'), radius('hard')]).toEqual([
      10, 30, 70, 150,
    ]);
    sim.weather = 'rain';
    expect(radius('hard')).toBeCloseTo(45, 9);
    expect(sim.sightRadius()).toBe(40);
  });

  it('crosses M10 in the script band and arrives at the landing', () => {
    // 520 m at steady is about 4.3 min of rowing (naval-war.md §1 row 2).
    const sim = skiff(M10_ROUTE);
    sim.setGear('steady');
    let arrived = false;
    let t = 0;
    while (!arrived && t < 600) {
      arrived = sim.step(NO_INTENT, DT).arrived;
      t += DT;
    }
    expect(arrived).toBe(true);
    expect(t).toBeGreaterThan(240);
    expect(t).toBeLessThan(290);
    expect(sim.state.s).toBeGreaterThanOrEqual(sim.spline.length - ARRIVE_MARGIN);
  });

  it('strokes at the gear rate and surges within a stroke', () => {
    const sim = skiff();
    sim.setGear('steady');
    let strokes = 0;
    for (let i = 0; i < 61 * 60; i++) if (sim.step(NO_INTENT, DT).stroke) strokes++;
    expect(strokes).toBe(26);
    // Mean along-track pace over whole strokes stays at the gear pace.
    const s0 = sim.state.s;
    run(sim, (60 / 26) * 4);
    expect((sim.state.s - s0) / ((60 / 26) * 4)).toBeCloseTo(2, 1);
  });

  it('bobs, pitches and rolls a little in waves, more in a storm', () => {
    const calm = skiff();
    const storm = skiff();
    storm.weather = 'storm';
    let calmMax = 0;
    let stormMax = 0;
    for (let i = 0; i < 600; i++) {
      calm.step(NO_INTENT, DT);
      storm.step(NO_INTENT, DT);
      calmMax = Math.max(calmMax, Math.abs(calm.state.roll), Math.abs(calm.state.pitch));
      stormMax = Math.max(stormMax, Math.abs(storm.state.roll), Math.abs(storm.state.pitch));
    }
    expect(calmMax).toBeGreaterThan(0.001);
    expect(calmMax).toBeLessThan((4 * Math.PI) / 180);
    expect(stormMax).toBeGreaterThan(calmMax * 2);
    expect(waveHeight(3, 4, 1, 0)).toBe(0);
    expect(Math.abs(waveHeight(3, 4, 1, 0.1))).toBeLessThanOrEqual(0.1);
  });

  it('is deterministic and restores from a copy of its state', () => {
    const a = skiff(M10_ROUTE);
    a.setGear('steady');
    run(a, 20, { steer: 0.5 });
    const b = new BoatSim(a.spline, a.profile, { ...a.state });
    run(a, 10, { hard: true });
    run(b, 10, { hard: true });
    expect(b.state).toEqual(a.state);
  });
});

describe('boat detection', () => {
  it('M10: steady passes the Somerset unheard at 122 m, hard is heard after the sound arrives', () => {
    const det = new BoatDetection();
    const ship = [{ id: 'somerset', x: 122, z: 0 }];
    const c = speedOfSound(8);
    expect(det.update(0, 0, 70, 150, c, ship, DT)).toEqual([
      { by: 'somerset', how: 'seen', distance: 122 },
    ]);
    expect(det.status.get('somerset')!.heard).toBe(false);
    // Hard: 122 m / 336 m/s = 0.36 s of travel before it is heard.
    let heardAt = -1;
    for (let i = 0; i < 60; i++) {
      const n = det.update(0, 0, 150, 150, c, ship, DT);
      if (n.some((x) => x.how === 'heard')) heardAt = i + 1;
    }
    expect(heardAt * DT).toBeCloseTo(122 / c, 1);
    expect(det.heardCount).toBe(1);
  });

  it('halved sight when low, per-watcher scales, edges re-arm, unknown watchers are dropped', () => {
    const det = new BoatDetection();
    expect(det.update(0, 0, 10, 75, 340, [{ id: 'w', x: 100, z: 0 }], DT)).toEqual([]);
    expect(det.update(0, 0, 10, 75, 340, [{ id: 'w', x: 100, z: 0, sight: 2 }], DT)).toHaveLength(
      1,
    );
    det.update(0, 0, 10, 75, 340, [{ id: 'w', x: 500, z: 0 }], DT);
    expect(det.update(0, 0, 10, 75, 340, [{ id: 'w', x: 50, z: 0 }], DT)).toHaveLength(1);
    expect(det.seenCount).toBe(2);
    det.update(0, 0, 10, 75, 340, [], DT);
    expect(det.status.size).toBe(0);
  });
});

describe('oar placeholder angles', () => {
  it('ships inboard, rests flat and sweeps with the stroke', () => {
    expect(oarAngles(0.3, true, true).inboard).toBe(true);
    expect(oarAngles(0.3, false, false).sweep).toBe(0);
    expect(oarAngles(0, true, false).sweep).toBeCloseTo(0.5, 9);
    expect(oarAngles(0.5, true, false).sweep).toBeCloseTo(-0.5, 9);
  });
});

describe('seated camera rig', () => {
  it('uses the seat eye and adds the seat tilt', () => {
    const rig = new FirstPersonCameraRig();
    rig.reset();
    const base = {
      feetX: 0,
      feetY: 1,
      feetZ: 0,
      heading: 0,
      pitch: 0,
      crouched: false,
      grounded: false,
      speed: 0,
      mantleProgress: null,
      landingSpeed: 0,
    };
    for (let i = 0; i < 60; i++)
      rig.update({ ...base, seatEye: 0.8, tiltPitch: 0.02, tiltRoll: -0.03 }, DT);
    expect(rig.pose.eyeHeight).toBeCloseTo(0.8, 6);
    expect(rig.pose.y).toBeCloseTo(1.8, 6);
    expect(rig.pose.pitch).toBeCloseTo(0.02, 6);
    expect(rig.pose.roll).toBeCloseTo(-0.03, 6);
  });
});

describe('boat system on the engine', () => {
  let rapier: Rapier;
  beforeAll(async () => {
    rapier = await loadRapier();
  });

  function setup() {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 600, hy: 0.5, hz: 600, groups: CollisionGroups.terrain });
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    const boat = new BoatSystem(e, { player, waterY: 0.5, celsius: 8 });
    boat.attach();
    return { e, player, boat, hook: createTestHook(e) };
  }
  const view = (e: Engine): BoatStateView => e.state().sections.boat as BoatStateView;

  it('seats the player, locks the musket, and rows on scripted input', () => {
    const { e, player, hook } = setup();
    hook.command('boat.board', {
      route: [
        { x: 0, z: -10 },
        { x: 0, z: -400 },
      ],
    });
    expect(player.seat?.kind).toBe('boat');
    expect(e.controls.fireLocked).toBe(true);
    expect(e.controls.view().sources).toContain(BOAT_LOCK);
    // Two pace presses (moveY crossing zero twice): rest -> slow -> steady.
    hook.input([
      { steps: 2, move: [0, 1] },
      { steps: 2, move: [0, 0] },
      { steps: 2, move: [0, 1] },
      { steps: 300, move: [0, 0] },
    ]);
    hook.step(306);
    let v = view(e);
    expect(v.gear).toBe('steady');
    expect(v.speed).toBeCloseTo(2, 3);
    // The player rides along: feet at the seat, camera at seat + 0.8 m.
    const pp = e.state().sections.player as { pos: number[]; seat: string };
    expect(pp.seat).toBe('boat');
    expect(pp.pos[2]!).toBeLessThan(-12);
    // Hard (Shift) and low (C).
    hook.input([{ steps: 120, hold: ['run'] }]);
    hook.step(120);
    expect(view(e).effective).toBe('hard');
    expect(view(e).audible).toBe(150);
    hook.input([{ steps: 360, hold: ['crouch'] }]);
    hook.step(360);
    v = view(e);
    expect(v.holdLow).toBe(true);
    expect(v.speed).toBeCloseTo(0.3, 3);
    expect(v.sight).toBe(75);
    // Steering right moves the boat to starboard (east when heading north).
    hook.input([{ steps: 240, move: [1, 0] }]);
    hook.step(240);
    expect(view(e).offset).toBeGreaterThan(1);
  });

  it('turns the view with the boat and reports watchers on the bus', () => {
    const { e, player, boat, hook } = setup();
    const notices: string[] = [];
    e.bus.on('boat.noticed', (n) => notices.push(`${n.by}:${n.how}`));
    boat.staticWatchers = [{ id: 'ship', x: 110, z: -200 }];
    hook.command('boat.board', {
      route: [
        { x: 0, z: 0 },
        { x: 0, z: -100 },
        { x: 100, z: -200 },
      ],
      gear: 'hard',
    });
    const h0 = player.heading;
    hook.step(60 * 50);
    expect(Math.abs(player.heading - h0)).toBeGreaterThan(0.5); // the bend turned the view
    expect(notices).toContain('ship:heard');
    expect(notices).toContain('ship:seen');
  });

  it('captures and restores mid-stroke, and leaves ashore', () => {
    const { e, player, hook } = setup();
    hook.command('boat.board', {
      route: [
        { x: 0, z: 0 },
        { x: 0, z: -300 },
      ],
      gear: 'steady',
    });
    hook.step(400);
    const save = hook.command('boat.capture');
    hook.step(300);
    const later = view(e);
    hook.command('boat.restore', save);
    hook.step(300);
    const again = view(e);
    expect(again.s).toBeCloseTo(later.s, 6);
    expect(again.pitchDeg).toBeCloseTo(later.pitchDeg, 6);
    expect(player.seat?.kind).toBe('boat');
    hook.command('boat.leave', { x: 5, z: -50 });
    expect(player.seat).toBeNull();
    expect(e.controls.fireLocked).toBe(false);
    hook.step(30);
    const pp = e.state().sections.player as { pos: number[]; seat: string | null };
    expect(pp.seat).toBeNull();
    expect(pp.pos[0]).toBeCloseTo(5, 3);
    expect(hook.command('boat.capture')).toBeNull();
  });

  it('keeps standing orders but takes no input while a mission holds move', () => {
    const { e, hook } = setup();
    hook.command('boat.board', {
      route: [
        { x: 0, z: 0 },
        { x: 0, z: -300 },
      ],
      gear: 'slow',
    });
    e.controls.set('mission-choice', { move: true, look: true, fire: true, interact: true });
    hook.input([{ steps: 60, move: [0, 1], hold: ['run'] }]);
    hook.step(60);
    expect(view(e).gear).toBe('slow');
    expect(view(e).effective).toBe('slow');
  });

  it('boards a mission path by id, rides in checkpoints and comes back on restore', () => {
    const { e, boat, hook } = setup();
    registerMissionCommands(e);
    hook.command('mission.load', sampleMission(), { skipIntro: true, autoHesitate: false });
    expect(hook.command('mission.path', 'p-road')).toMatchObject({ id: 'p-road' });
    expect(hook.command('mission.path', 'nope')).toBeNull();
    hook.command('boat.board', { route: 'p-road', gear: 'steady' });
    expect(view(e).length).toBeCloseTo(150, 3);
    hook.step(300);
    hook.mission.inject({ type: 'enterZone', zone: 'z-road', who: 'player' });
    hook.step(2);
    const cp = hook.command('mission.lastCheckpoint') as CheckpointData;
    expect(cp).not.toBeNull();
    const saved = cp.world.systems[BOAT_SYSTEM_KEY] as { state: { s: number }; seated: boolean };
    expect(saved.seated).toBe(true);
    expect(saved.state.s).toBeGreaterThan(5);
    hook.step(600);
    expect(view(e).s).toBeGreaterThan(saved.state.s + 15);
    hook.mission.restore(cp);
    hook.step(1);
    expect(view(e).s).toBeCloseTo(saved.state.s, 0);
    expect(boat.aboard).toBe(true);
    expect(() => hook.command('boat.board', { route: 'p-missing' })).toThrow(/no such path/);
  });
});
