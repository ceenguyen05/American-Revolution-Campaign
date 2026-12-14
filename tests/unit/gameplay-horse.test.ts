import { beforeAll, describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { createTestHook } from '../../src/core/test-hook';
import { zoneBadness, withBadGround } from '../../src/gameplay/horse/horse-ground';
import {
  HORSE_PROFILES,
  horseProfile,
  type HorseProfile,
} from '../../src/gameplay/horse/horse-profiles';
import {
  gaitAtSpeed,
  HorseSim,
  newHorseState,
  NO_HORSE_INTENT,
  type HorseGround,
  type HorseIntent,
} from '../../src/gameplay/horse/horse-sim';
import {
  HORSE_LOCK,
  HorseSystem,
  type HorseSave,
  type HorseStateView,
} from '../../src/gameplay/horse/horse-system';
import { missionHorseFor, STAND_BY_OFFSET } from '../../src/gameplay/horse/mission-horse';
import { registerMissionCommands } from '../../src/gameplay/mission/commands';
import { missionUsesHorse } from '../../src/gameplay/mission/horse-link';
import { HORSE_SYSTEM_KEY } from '../../src/gameplay/mission/mission-host';
import { Player } from '../../src/gameplay/player/player';
import { M10, SLICE_REGISTRIES } from '../../src/missions/data';
import type { CheckpointData, MissionRuntimeState } from '../../src/missions/runtime-api';
import { MAIN_ROLE, type MissionDef } from '../../src/missions/schema';
import { validateMission } from '../../src/missions/validate';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;
const DEG = Math.PI / 180;
const BAY = HORSE_PROFILES['horse-bay']!;
const flat: HorseGround = { height: () => 0 };
/** Ground rising toward north (-z) at `deg` from z = `from` on. */
const rampNorth = (deg: number, from = 0): HorseGround => ({
  height: (_x, z) => (z < from ? (from - z) * Math.tan(deg * DEG) : 0),
});
/** Ground falling toward north (-z) at `deg` from z = `from` on. */
const descentNorth = (deg: number, from = 0): HorseGround => ({
  height: (_x, z) => (z < from ? -(from - z) * Math.tan(deg * DEG) : 0),
});
const mud = (badness: number): HorseGround => ({ height: () => 0, badness: () => badness });

function intent(patch: Partial<HorseIntent> = {}): HorseIntent {
  return { ...NO_HORSE_INTENT, ...patch };
}

/** Steps `seconds` with a constant intent (edges only on the first step). */
function run(
  sim: HorseSim,
  seconds: number,
  i: Partial<HorseIntent> = {},
  ground: HorseGround = flat,
): void {
  const n = Math.round(seconds / DT);
  for (let k = 0; k < n; k++) {
    sim.step(k === 0 ? intent(i) : intent({ ...i, paceUp: false, paceDown: false }), DT, ground);
  }
}

/** A fresh sim at the origin facing north. */
function horse(profile: HorseProfile = BAY, seed = 7): HorseSim {
  return new HorseSim(profile, newHorseState(profile, 0, 0, 0, 0, seed));
}

/** Steps the standing gait up `n` times (one press per step). */
function paceUp(sim: HorseSim, n: number, ground: HorseGround = flat): void {
  for (let k = 0; k < n; k++) sim.step(intent({ paceUp: true }), DT, ground);
}

describe('horse profiles', () => {
  it('has a profile for every slice mount, with gaits in order', () => {
    for (const id of SLICE_REGISTRIES.mounts ?? []) {
      const p = HORSE_PROFILES[id];
      expect(p, id).toBeDefined();
      const s = p!.speed;
      expect(s.walk).toBeLessThan(s.trot);
      expect(s.trot).toBeLessThan(s.canter);
      expect(s.canter).toBeLessThan(s.gallop);
    }
  });

  it('agrees with the ride research: Dawes 5 mph between walk and trot, Revere averages 4.5 to 9 m/s', () => {
    const mph5 = (5 * 1609.344) / 3600;
    expect(BAY.speed.walk).toBeLessThan(mph5);
    expect(BAY.speed.trot).toBeGreaterThan(mph5);
    // 12.5 miles in 0.5 to 1.5 h with stops: a mix of trot, canter and gallop covers it.
    expect(BAY.speed.trot).toBeLessThan(4.5);
    expect(BAY.speed.gallop).toBeGreaterThan(9);
  });

  it('merges overrides field by field', () => {
    const p = horseProfile('horse-officer', { speed: { gallop: 9 } as HorseProfile['speed'] });
    expect(p.speed.gallop).toBe(9);
    expect(p.speed.trot).toBe(HORSE_PROFILES['horse-officer']!.speed.trot);
    expect(horseProfile('no-such-horse').id).toBe('horse-bay');
  });
});

describe('horse sim: gaits, acceleration, turning', () => {
  it('steps through walk, trot, canter and gallop to the profile speeds, and reins back', () => {
    const sim = horse();
    const want = [BAY.speed.walk, BAY.speed.trot, BAY.speed.canter, BAY.speed.gallop];
    const names = ['walk', 'trot', 'canter', 'gallop'];
    for (let g = 0; g < 4; g++) {
      paceUp(sim, 1);
      run(sim, 8);
      expect(sim.state.gait).toBe(names[g]);
      expect(sim.state.speed).toBeCloseTo(want[g]!, 3);
      expect(gaitAtSpeed(BAY, sim.state.speed)).toBe(names[g]);
    }
    // Down to a halt and one more step down: rein back.
    for (let k = 0; k < 5; k++) sim.step(intent({ paceDown: true }), DT, flat);
    run(sim, 6);
    expect(sim.state.gait).toBe('back');
    expect(sim.state.speed).toBeCloseTo(-BAY.speed.back, 3);
  });

  it('gallops from a halt in 4 to 6.5 s on the spur and pulls up from the gallop in under 2.5 s', () => {
    const sim = horse();
    let t = 0;
    while (sim.state.speed < BAY.speed.gallop * 0.95 && t < 20) {
      sim.step(intent({ spur: true }), DT, flat);
      t += DT;
    }
    expect(t).toBeGreaterThan(4);
    expect(t).toBeLessThan(6.5);
    run(sim, 2, { spur: true });
    let stop = 0;
    while (sim.state.speed > 0.01 && stop < 10) {
      sim.step(intent({ rein: true }), DT, flat);
      stop += DT;
    }
    expect(stop).toBeLessThan(2.5);
  });

  it('turns quickly at a walk and wide at the gallop (radius grows with speed)', () => {
    const walk = horse();
    paceUp(walk, 1);
    run(walk, 4);
    run(walk, 2, { steer: 1 });
    expect(walk.state.yawRate / DEG).toBeCloseTo(BAY.turnDeg.walk, 0);

    const gallop = horse();
    run(gallop, 8, { spur: true });
    run(gallop, 1.5, { spur: true, steer: 1 });
    const rate = gallop.state.yawRate;
    const cap = Math.min(BAY.turnDeg.gallop * DEG, BAY.lateralAccel / gallop.state.speed);
    expect(rate).toBeCloseTo(cap, 2);
    const radius = gallop.state.speed / rate;
    expect(radius).toBeGreaterThan(15);
    expect(radius).toBeLessThan(30);
    // Leans into the turn (right turn: right side down).
    expect(gallop.state.roll).toBeGreaterThan(5 * DEG);
  });
});

describe('horse sim: stamina', () => {
  it('blows after about the profile gallop seconds, then canters on the spur until recovered', () => {
    const sim = horse();
    let t = 0;
    while (!sim.state.blown && t < 120) {
      sim.step(intent({ spur: true }), DT, flat);
      t += DT;
    }
    expect(sim.state.blown).toBe(true);
    expect(t).toBeGreaterThan(BAY.gallopSeconds);
    expect(t).toBeLessThan(BAY.gallopSeconds + 6);
    run(sim, 6, { spur: true });
    expect(sim.state.effective).toBe('canter');
    expect(sim.state.speed).toBeCloseTo(BAY.speed.canter, 2);
    // Halt: back above the resume share in about blownResume * recoverSeconds.
    run(sim, 3, { rein: true });
    let rest = 0;
    while (sim.state.blown && rest < 60) {
      sim.step(intent(), DT, flat);
      rest += DT;
    }
    expect(rest).toBeGreaterThan(BAY.blownResume * BAY.recoverSeconds - 3);
    expect(rest).toBeLessThan(BAY.blownResume * BAY.recoverSeconds + 1);
    run(sim, 8, { spur: true });
    expect(sim.state.effective).toBe('gallop');
  });

  it('drains slowly at the canter and refills at a walk', () => {
    const sim = horse();
    paceUp(sim, 3);
    run(sim, 60);
    expect(sim.state.stamina).toBeGreaterThan(0.7);
    expect(sim.state.stamina).toBeLessThan(0.8);
    for (let k = 0; k < 2; k++) sim.step(intent({ paceDown: true }), DT, flat);
    run(sim, 10);
    expect(sim.state.stamina).toBeGreaterThan(0.95);
  });
});

describe('horse sim: terrain, slope limits, stumbles and falls', () => {
  it('follows the ground height and pitches with the slope', () => {
    const sim = horse();
    paceUp(sim, 2);
    run(sim, 10, {}, rampNorth(10));
    const z = sim.state.z;
    expect(z).toBeLessThan(-10);
    expect(sim.state.y).toBeCloseTo(-z * Math.tan(10 * DEG), 1);
    expect(sim.state.pitch / DEG).toBeCloseTo(10, 0);
  });

  it('slows on a stiff climb and refuses a face steeper than the limit', () => {
    const sim = horse();
    run(sim, 10, { spur: true }, rampNorth(22, 1e6));
    const t = (22 - BAY.slope.climbEase) / (BAY.slope.climbWalk - BAY.slope.climbEase);
    expect(sim.state.speed).toBeCloseTo(
      BAY.speed.gallop + (BAY.speed.walk - BAY.speed.gallop) * t,
      1,
    );

    const face = horse();
    let refused = false;
    for (let k = 0; k < 600; k++) {
      const ev = face.step(intent({ paceUp: k < 2 }), DT, rampNorth(45, -10));
      refused ||= ev.refused;
    }
    expect(refused).toBe(true);
    expect(face.state.refusing).toBe(true);
    expect(face.state.speed).toBe(0);
    expect(face.state.z).toBeGreaterThan(-12);
    expect(face.state.falls).toBe(0);
    // It can still turn away and walk off.
    run(face, 3, { steer: 1 });
    run(face, 4);
    expect(face.state.refusing).toBe(false);
  });

  it('a steep descent at the gallop is a fall; walking down it is not', () => {
    const fast = horse();
    fast.state.speed = BAY.speed.gallop;
    fast.state.gait = 'gallop';
    run(fast, 2, {}, descentNorth(32, -2));
    expect(fast.state.falls).toBe(1);
    expect(['descent', 'stumble']).toContain(fast.state.lastFall);

    const slow = horse();
    paceUp(slow, 1);
    run(slow, 20, {}, descentNorth(32, -2));
    expect(slow.state.falls).toBe(0);
    expect(slow.state.stumbles).toBe(0);
  });

  it('bad ground at speed stumbles and falls; firm ground never does', () => {
    const firm = horse();
    run(firm, 60, { spur: true }, flat);
    expect(firm.state.stumbles + firm.state.falls).toBe(0);

    const boggy = horse();
    let fell = false;
    let rose = false;
    for (let k = 0; k < 60 * 30; k++) {
      const ev = boggy.step(intent({ spur: true }), DT, mud(1));
      fell ||= ev.fell !== null;
      rose ||= ev.rose;
    }
    expect(boggy.state.stumbles + boggy.state.falls).toBeGreaterThan(0);
    expect(fell).toBe(true);
    expect(rose).toBe(true);
    // Mud caps the speed.
    expect(boggy.state.speed).toBeLessThanOrEqual(BAY.speed.gallop * (1 - BAY.groundSlow) + 1e-6);

    // At a walk the same mud is safe.
    const careful = horse();
    paceUp(careful, 1);
    run(careful, 60, {}, mud(1));
    expect(careful.state.stumbles + careful.state.falls).toBe(0);
  });

  it('is down for downSeconds after a fall, with no control, then gets up', () => {
    const sim = horse();
    sim.state.speed = 10;
    sim.state.gait = 'gallop';
    const wall: HorseGround = {
      height: () => 0,
      obstacle: (_x, _y, z, _dx, dz, max) => (dz < 0 && z - -5 <= max ? Math.max(0, z + 5) : null),
    };
    const ev = sim.step(intent({ spur: true }), DT, wall);
    let fellAt = ev.fell;
    for (let k = 0; k < 60 && !fellAt; k++)
      fellAt = sim.step(intent({ spur: true }), DT, wall).fell;
    expect(fellAt).toBe('collision');
    expect(sim.state.z).toBeGreaterThan(-5 + BAY.halfLength - 0.2);
    expect(sim.state.downLeft).toBeGreaterThan(0);
    // No control while down.
    run(sim, BAY.downSeconds - 0.2, { spur: true, steer: 1 }, wall);
    expect(sim.state.speed).toBe(0);
    expect(sim.state.yawRate).toBe(0);
    let rose = false;
    for (let k = 0; k < 30; k++) rose ||= sim.step(intent(), DT, wall).rose;
    expect(rose).toBe(true);
    expect(sim.state.falls).toBe(1);
    expect(sim.state.gait).toBe('halt');
  });

  it('a wall at a walk stops without a fall; a sheer bank is refused at a canter and a fall at the gallop', () => {
    const sim = horse();
    paceUp(sim, 1);
    const wall: HorseGround = {
      height: () => 0,
      obstacle: (_x, _y, z, _dx, dz, max) => (dz < 0 && z + 5 <= max ? Math.max(0, z + 5) : null),
    };
    run(sim, 6, {}, wall);
    expect(sim.state.falls).toBe(0);
    expect(sim.state.speed).toBeLessThan(BAY.speed.walk);
    expect(sim.state.z).toBeGreaterThan(-5 + BAY.halfLength - 0.2);

    const drop: HorseGround = { height: (_x, z) => (z < -30 ? -2 : 0) };
    const canter = horse();
    paceUp(canter, 3);
    run(canter, 10, {}, drop);
    expect(canter.state.falls).toBe(0);
    expect(canter.state.refusing).toBe(true);
    expect(canter.state.z).toBeGreaterThan(-30);
    const gallop = horse();
    paceUp(gallop, 4);
    run(gallop, 8, {}, drop);
    expect(gallop.state.falls).toBe(1);
    expect(gallop.state.lastFall).toBe('descent');
  });

  it('lays bad-ground zones over the ground (worst wins, fading at the rim)', () => {
    const zones = [{ id: 'clay', x: 0, z: 0, radius: 10, badness: 1, edge: 2 }];
    expect(zoneBadness(zones, 0, 0)).toBe(1);
    expect(zoneBadness(zones, 9, 0)).toBeCloseTo(0.5, 5);
    expect(zoneBadness(zones, 11, 0)).toBe(0);
    const g = withBadGround({ height: () => 3, badness: () => 0.3 }, () => zones);
    expect(g.height(0, 0, 0)).toBe(3);
    expect(g.badness!(0, 0)).toBe(1);
    expect(g.badness!(50, 0)).toBe(0.3);
  });
});

describe('horse sim: determinism, checkpoints, rider motion', () => {
  /** 40 s on mixed ground with a weaving rein, the same every time. */
  function weave(sim: HorseSim, steps: number, from = 0): void {
    const g = mud(0.55);
    for (let k = from; k < from + steps; k++) {
      sim.step(
        intent({ spur: k % 900 < 700, steer: Math.sin(k / 90), paceUp: k % 600 === 0 }),
        DT,
        g,
      );
    }
  }

  it('gives the same run for the same seed and inputs', () => {
    const a = horse(BAY, 99);
    const b = horse(BAY, 99);
    weave(a, 2400);
    weave(b, 2400);
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
    expect(a.state.stumbles + a.state.falls).toBeGreaterThan(0);
  });

  it('restores a checkpoint exactly (JSON round trip mid-run)', () => {
    const a = horse(BAY, 5);
    weave(a, 900);
    const save = JSON.parse(JSON.stringify(a.state)) as typeof a.state;
    weave(a, 1500, 900);
    const b = new HorseSim(BAY, save);
    weave(b, 1500, 900);
    expect(JSON.stringify(b.state)).toBe(JSON.stringify(a.state));
  });

  it('bobs the seat by gait: the trot bounces more than the walk, the canter rocks', () => {
    const peak = (n: number): { heave: number; pitch: number } => {
      const sim = horse();
      paceUp(sim, n);
      run(sim, 8);
      let heave = 0;
      let pitch = 0;
      for (let k = 0; k < 120; k++) {
        sim.step(intent(), DT, flat);
        const m = sim.rider();
        heave = Math.max(heave, Math.abs(m.heave));
        pitch = Math.max(pitch, Math.abs(m.pitch));
      }
      return { heave, pitch };
    };
    const walk = peak(1);
    const trot = peak(2);
    const canter = peak(3);
    expect(trot.heave).toBeGreaterThan(walk.heave * 2);
    expect(canter.pitch).toBeGreaterThan(trot.pitch * 3);
    const still = horse();
    run(still, 1);
    expect(still.rider().heave).toBe(0);
  });
});

describe('horse system on the engine (seat, mount, dismount, checkpoints)', () => {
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
    const horse = new HorseSystem(e, { player, groundAt: () => 0 });
    horse.attach();
    const hook = createTestHook(e);
    return { e, player, horse, hook };
  }
  const view = (e: Engine): HorseStateView => e.state().sections.horse as HorseStateView;

  it('canMount is true only on foot within reach of a live horse; claimInteract keeps the rider seated', () => {
    const { e, player, horse, hook } = setup();
    expect(e.command('horse.canMount')).toBe(false); // no horse yet
    horse.place({ x: 12, z: 0, heading: 0 });
    expect(e.command('horse.canMount')).toBe(false); // too far
    horse.place({ x: 1.5, z: 0, heading: 0 });
    expect(e.command('horse.canMount')).toBe(true);
    expect(e.command('horse.seated')).toBe(false);
    hook.input([{ steps: 2, hold: ['interact'] }, { steps: 2 }]);
    hook.step(4);
    expect(player.seat?.kind).toBe('horse');
    expect(e.command('horse.canMount')).toBe(false); // already seated
    expect(e.command('horse.seated')).toBe(true);
    // The level layer answers the key from the saddle: the press that follows does not dismount.
    const off = e.bus.on('player.interact', () => void e.command('horse.claimInteract'));
    hook.input([{ steps: 2, hold: ['interact'] }, { steps: 2 }]);
    hook.step(4);
    expect(view(e).mounted).toBe(true);
    off();
    hook.input([{ steps: 2, hold: ['interact'] }, { steps: 2 }]);
    hook.step(4);
    expect(view(e).mounted).toBe(false);
  });

  it('a foot role after a mounted one puts the rider at the segment spawn, not where the horse is', () => {
    const { player, horse, hook } = setup();
    horse.place({ x: 1.5, z: 0, heading: 0 });
    hook.input([{ steps: 2, hold: ['interact'] }, { steps: 2 }]);
    hook.step(4);
    expect(player.seat?.kind).toBe('horse');
    horse.set({ x: 200, z: -300 });
    const mh = missionHorseFor(horse, player);
    mh.footRole({ x: 20, z: -40, headingDeg: 90 });
    expect(player.seat).toBeNull();
    const f = player.controller.state.feet;
    expect([Math.round(f.x), Math.round(f.z)]).toEqual([20, -40]);
    expect(player.heading).toBeCloseTo(Math.PI / 2, 5);
  });

  it('mounts on interact within reach, rides on the seat keys, refuses to dismount at speed', () => {
    const { e, player, horse, hook } = setup();
    horse.place({ x: 1.5, z: 0, heading: 0 });
    expect(view(e).reach).toBeLessThan(2.4);
    hook.input([{ steps: 2, hold: ['interact'] }, { steps: 2 }]);
    hook.step(4);
    expect(player.seat?.kind).toBe('horse');
    expect(view(e).mounted).toBe(true);
    expect(e.controls.fireLocked).toBe(true);
    expect(e.controls.view().sources).toContain(HORSE_LOCK);
    // Eye at saddle height + eye (the rig eases the eye down over a few frames).
    hook.step(30);
    for (let k = 0; k < 30; k++) player.frame(1, DT);
    expect(player.pose.y).toBeCloseTo(BAY.saddleHeight + BAY.eye, 1);

    // W twice: trot. Then Shift: gallop.
    hook.input([
      { steps: 2, move: [0, 1] },
      { steps: 2, move: [0, 0] },
      { steps: 2, move: [0, 1] },
      { steps: 300, move: [0, 0] },
    ]);
    hook.step(306);
    expect(view(e).gait).toBe('trot');
    expect(view(e).speed).toBeCloseTo(BAY.speed.trot, 2);
    hook.input([{ steps: 480, hold: ['run'] }]);
    hook.step(480);
    expect(view(e).moving).toBe('gallop');
    // The player rides along with the horse.
    const pp = e.state().sections.player as { pos: number[] };
    expect(pp.pos[2]).toBeLessThan(-40);
    expect(pp.pos[2]).toBeCloseTo(view(e).pos[2] - BAY.saddleForward, 0);

    // E at the gallop: refused.
    hook.input([{ steps: 2, hold: ['run', 'interact'] }]);
    hook.step(2);
    expect(view(e).mounted).toBe(true);

    // Pull up (C held), then E: on foot beside the horse, lock off.
    hook.input([{ steps: 240, hold: ['crouch'] }, { steps: 2, hold: ['interact'] }, { steps: 2 }]);
    hook.step(244);
    expect(view(e).mounted).toBe(false);
    expect(player.seat).toBeNull();
    expect(e.controls.fireLocked).toBe(false);
    const feet = player.controller.state.feet;
    const hv = view(e);
    expect(Math.hypot(feet.x - hv.pos[0], feet.z - hv.pos[2])).toBeCloseTo(1.1, 1);
  });

  it('captures and restores the horse exactly, seated or not', () => {
    const { e, player, horse, hook } = setup();
    horse.place({ x: 0, z: 0, heading: Math.PI / 2, seatPlayer: true, seed: 3 });
    horse.set({ gait: 'canter' });
    hook.step(240);
    const save = hook.command('horse.capture') as HorseSave;
    expect(save.seated).toBe(true);
    hook.step(240);
    const after = view(e);
    hook.command('horse.restore', save);
    expect(player.seat?.kind).toBe('horse');
    expect(view(e).pos[0]).toBeCloseTo(save.state.x, 2);
    hook.step(240);
    expect(view(e).pos).toEqual(after.pos);
    hook.command('horse.restore', null);
    expect(view(e).present).toBe(false);
    expect(player.seat).toBeNull();
  });

  it('reports mounted changes and ridden falls to listeners', () => {
    const { horse, player } = setup();
    const mounted: boolean[] = [];
    const falls: boolean[] = [];
    horse.onMounted((m) => mounted.push(m));
    horse.onFall((_c, ridden) => falls.push(ridden));
    horse.place({ x: 0, z: 0, seatPlayer: true });
    horse.badGround = [{ id: 'bog', x: 0, z: 0, radius: 500, badness: 1 }];
    // Spurred (Shift held) through deep mud: a stumble no longer checks the horse.
    for (let k = 0; k < 60 * 40 && falls.length === 0; k++) {
      player.seatIntent.hard = true;
      horse.step(DT);
    }
    horse.dismount(true);
    expect(mounted).toEqual([false, true, false]);
    expect(falls[0]).toBe(true);
  });
});

describe('mission host: mounted segments, playerMounted, falls as losses', () => {
  let rapier: Rapier;
  beforeAll(async () => {
    rapier = await loadRapier();
  });

  /** Sample mission with a mounted segment: `friend` rides out at (50, 0) facing east, `z-town` returns on foot. */
  function rideMission(): MissionDef {
    const m = sampleMission();
    delete m.role.mount;
    m.segments = [
      {
        id: 'seg-ride',
        role: { ...m.role, mount: 'horse-bay' },
        card: {
          date: { start: '1775-04-18', label: 'April 18, 1775' },
          place: { name: 'The road', region: 'Massachusetts Bay' },
        },
        spawn: { position: { x: 50, y: 0, z: 0 }, headingDeg: 90 },
      },
    ];
    m.checkpoints.push({ id: 'cp-ride', label: 'Riding' });
    m.triggers.push(
      {
        id: 'tr-ride',
        when: { kind: 'interact', target: 'friend' },
        do: [
          { do: 'switchRole', segment: 'seg-ride' },
          { do: 'checkpoint', checkpoint: 'cp-ride' },
        ],
      },
      {
        id: 'tr-foot',
        when: { kind: 'interact', target: 'z-town' },
        do: [{ do: 'switchRole', segment: MAIN_ROLE }],
      },
      {
        id: 'tr-mounted',
        when: { kind: 'playerMounted', mounted: true },
        do: [{ do: 'setFlag', flag: 'rode', value: true }],
      },
    );
    return m;
  }

  function setup(withSceneHorse = true) {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 600, hy: 0.5, hz: 600, groups: CollisionGroups.terrain });
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    let horse: HorseSystem | null = null;
    if (withSceneHorse) {
      e.addCommand('horse.mission', () => {
        if (!horse) {
          horse = new HorseSystem(e, { player, groundAt: () => 0 });
          horse.attach();
        }
        return Promise.resolve(missionHorseFor(horse, player));
      });
    }
    const commands = registerMissionCommands(e);
    const hook = createTestHook(e);
    return { e, player, hook, commands, horseOf: () => horse };
  }
  const state = (e: Engine) => e.command('mission.state') as MissionRuntimeState;
  const view = (e: Engine): HorseStateView => e.state().sections.horse as HorseStateView;
  const stepUntil = (hook: ReturnType<typeof createTestHook>, done: () => boolean, max = 600) => {
    for (let k = 0; k < max && !done(); k++) hook.step(1);
  };

  it('knows which missions ride: M10 (segments), the sample (main role), not one on foot', () => {
    expect(missionUsesHorse(M10)).toBe(true);
    expect(missionUsesHorse(sampleMission())).toBe(true);
    const foot = sampleMission();
    delete foot.role.mount;
    expect(missionUsesHorse(foot)).toBe(false);
    expect(validateMission(rideMission()).errors).toEqual([]);
  });

  it('loads nothing for a mission on foot', () => {
    const { hook, commands } = setup();
    const foot = sampleMission();
    delete foot.role.mount;
    hook.command('mission.load', foot, { skipIntro: true, autoHesitate: false });
    expect(commands.current()!.horseReady).toBeNull();
  });

  it('a main role with a mount starts on foot with its horse waiting beside the player', async () => {
    const { e, player, hook, commands } = setup();
    hook.command('mission.load', sampleMission(), { skipIntro: true, autoHesitate: false });
    await commands.current()!.horseReady;
    hook.step(2);
    const v = view(e);
    expect(v.present).toBe(true);
    expect(v.mounted).toBe(false);
    expect(player.seat).toBeNull();
    expect(v.pos[0]).toBeCloseTo(STAND_BY_OFFSET, 3);
    expect(state(e).facts.mounted).toBe(false);
  });

  it('mounts at the segment spawn, feeds playerMounted, counts falls as losses, checkpoints and returns on foot', async () => {
    const { e, player, hook, commands } = setup();
    hook.command('mission.load', rideMission(), { skipIntro: true, autoHesitate: false });
    const host = commands.current()!;
    await host.horseReady;
    expect(host.horseLoaded).toBe(true);

    hook.mission.inject({ type: 'interact', target: 'friend' });
    stepUntil(hook, () => view(e).mounted);
    expect(player.seat?.kind).toBe('horse');
    let v = view(e);
    expect(v.pos[0]).toBeCloseTo(50, 3);
    expect(v.yawDeg).toBeCloseTo(90, 3);
    hook.step(2);
    expect(state(e).facts.mounted).toBe(true);
    // Triggers run once the segment card has gone.
    stepUntil(hook, () => state(e).flags.rode === true);
    expect(state(e).flags.rode).toBe(true);
    stepUntil(hook, () => hook.command('mission.lastCheckpoint') !== null);
    const cp = hook.command('mission.lastCheckpoint') as CheckpointData;
    expect(cp.checkpointId).toBe('cp-ride');
    expect(cp.world.player.mounted).toBe(true);
    const saved = cp.world.systems[HORSE_SYSTEM_KEY] as HorseSave;
    expect(saved.seated).toBe(true);
    expect(saved.profile).toBe('horse-bay');

    // Gallop into deep mud until the horse goes down: one loss per fall.
    hook.command('horse.ground', [{ id: 'bog', x: 50, z: 0, radius: 400, badness: 1 }]);
    hook.input([{ steps: 60 * 60, hold: ['run'] }]);
    stepUntil(hook, () => view(e).falls > 0, 60 * 60);
    hook.clearInput();
    expect(view(e).falls).toBe(1);
    hook.step(2);
    expect(state(e).stats.losses).toBe(1);
    expect(state(e).facts.mounted).toBe(true); // the rider is back up after the fall

    // Restore the checkpoint: no losses, mounted, horse where it was.
    hook.mission.restore(cp);
    hook.step(1);
    v = view(e);
    expect(v.mounted).toBe(true);
    expect(v.falls).toBe(0);
    expect(v.pos[0]).toBeCloseTo(saved.state.x, 3);
    expect(state(e).stats.losses).toBe(0);
    expect(state(e).facts.mounted).toBe(true);

    // Back to the main role: on foot, no horse.
    hook.command('horse.ground', []);
    hook.mission.inject({ type: 'interact', target: 'z-town' });
    stepUntil(hook, () => !view(e).present);
    expect(player.seat).toBeNull();
    hook.step(2);
    expect(state(e).facts.mounted).toBe(false);
  });

  it('makes a headless horse when the scene has none (no rider, no losses)', async () => {
    const { e, hook, commands } = setup(false);
    hook.command('mission.load', rideMission(), { skipIntro: true, autoHesitate: false });
    await commands.current()!.horseReady;
    hook.mission.inject({ type: 'interact', target: 'friend' });
    stepUntil(hook, () => view(e).present);
    expect(view(e).present).toBe(true);
    expect(view(e).mounted).toBe(false);
    hook.command('mission.unload');
    expect(view(e).present).toBe(false);
  });
});
