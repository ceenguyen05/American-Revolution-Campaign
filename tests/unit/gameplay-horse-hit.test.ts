/**
 * E-10b (ADR 0016 D-33): the player's horse can be shot down. Hit-zone geometry, the wound
 * model on the seeded generator, death (never a fall, never rises, slides to a stop), the
 * NPC ball path into the horse, the exposure of a rider passing a volley, and the engine
 * side: thrown rider, knock-down lock, one loss in `losses`, no remount, checkpoints.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { createTestHook } from '../../src/core/test-hook';
import {
  CARCASS_PART,
  HORSE_SHAPES,
  castHorse,
  capsuleRay,
  zoneOfPart,
} from '../../src/gameplay/horse/horse-hit';
import { HORSE_HIT, HORSE_ZONES } from '../../src/gameplay/horse/horse-hit-tuning';
import { horseProfile } from '../../src/gameplay/horse/horse-profiles';
import {
  HorseSim,
  NO_HORSE_INTENT,
  newHorseState,
  type HorseGround,
  type HorsePose,
} from '../../src/gameplay/horse/horse-sim';
import {
  HORSE_THROWN_LOCK,
  HorseSystem,
  type HorseSave,
  type HorseStateView,
} from '../../src/gameplay/horse/horse-system';
import { missionHorseFor } from '../../src/gameplay/horse/mission-horse';
import { registerMissionCommands } from '../../src/gameplay/mission/commands';
import { HORSE_SYSTEM_KEY } from '../../src/gameplay/mission/mission-host';
import { attachMissionNpcs } from '../../src/gameplay/npc/mission-npc';
import { NpcWorld } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { Player } from '../../src/gameplay/player/player';
import { addBallTarget, ballTargets } from '../../src/gameplay/weapons/ball-targets';
import type { CheckpointData, MissionRuntimeState } from '../../src/missions/runtime-api';
import type { GroupDef, MissionDef } from '../../src/missions/schema';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;
const flat: HorseGround = { height: () => 0 };
const pose0: HorsePose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };

/** A ray from the horse's right side (east, heading north) toward (f, y) in horse space. */
function fromRight(f: number, y: number, p: HorsePose = pose0) {
  // Heading 0: forward is -z, right is +x.
  const o = { x: p.x + 20, y: p.y + y, z: p.z - f };
  return castHorse(p, false, o, { x: -1, y: 0, z: 0 }, 100);
}

describe('hit zones (geometry)', () => {
  it('a ball from the side finds the zone it was aimed at', () => {
    expect(zoneOfPart(fromRight(0, 1.2)!.part)).toBe('body');
    expect(zoneOfPart(fromRight(-0.9, 1.2)!.part)).toBe('body');
    expect(zoneOfPart(fromRight(1.05, 1.7)!.part)).toBe('neck');
    expect(zoneOfPart(fromRight(1.45, 1.95)!.part)).toBe('head');
    expect(zoneOfPart(fromRight(0.75, 0.4)!.part)).toBe('legs');
    expect(zoneOfPart(fromRight(-0.72, 0.4)!.part)).toBe('legs');
    // Over the back, under the belly between the legs, ahead of the nose: clear.
    expect(fromRight(0, 1.75)).toBeNull();
    expect(fromRight(0, 0.5)).toBeNull();
    expect(fromRight(2.0, 1.5)).toBeNull();
    // The entry is on the near (right) skin: 20 m out less the body radius.
    expect(fromRight(0, 1.18)!.distance).toBeCloseTo(20 - 0.31, 3);
  });

  it('follows the horse: heading, position and ground height', () => {
    const p: HorsePose = { x: 50, y: 3, z: -20, yaw: Math.PI / 2, pitch: 0, roll: 0 };
    // Heading east: forward +x. A ball from the north (-z) at the barrel.
    const hit = castHorse(p, false, { x: 50, y: 4.2, z: -40 }, { x: 0, y: 0, z: 1 }, 100);
    expect(zoneOfPart(hit!.part)).toBe('body');
    // Out of range of `max`: no hit.
    expect(castHorse(p, false, { x: 50, y: 4.2, z: -40 }, { x: 0, y: 0, z: 1 }, 10)).toBeNull();
    // From the front along the spine: the head comes first.
    const front = castHorse(p, false, { x: 80, y: 4.9, z: -20 }, { x: -1, y: 0, z: 0 }, 100);
    expect(zoneOfPart(front!.part)).toBe('head');
  });

  it('a dead horse is one low carcass that stops balls and has no zone', () => {
    const o = { x: 20, y: 0.3, z: 0 };
    const hit = castHorse(pose0, true, { ...o, x: -20 }, { x: 1, y: 0, z: 0 }, 100);
    expect(hit?.part).toBe(CARCASS_PART);
    expect(zoneOfPart(CARCASS_PART)).toBeNull();
    expect(castHorse(pose0, true, { x: 20, y: 1.2, z: 0 }, { x: -1, y: 0, z: 0 }, 100)).toBeNull();
  });

  it('capsule ray: cylinder, caps, misses, and a start inside', () => {
    const s = HORSE_SHAPES[2]!;
    // Along the axis from behind: enters the rear cap.
    const t = capsuleRay({ x: -5, y: 1.18, z: 0 }, { x: 1, y: 0, z: 0 }, s);
    expect(t).toBeCloseTo(-0.72 - 0.31 + 5, 4);
    expect(capsuleRay({ x: -5, y: 3, z: 0 }, { x: 1, y: 0, z: 0 }, s)).toBeNull();
    expect(capsuleRay({ x: 0, y: 1.18, z: 0 }, { x: 1, y: 0, z: 0 }, s)).toBeNull();
    // Behind the ray: no hit.
    expect(capsuleRay({ x: 0, y: 1.18, z: 5 }, { x: 0, y: 0, z: 1 }, s)).toBeNull();
  });
});

describe('wounds and death (sim)', () => {
  const bay = horseProfile('horse-bay');

  it('wounds add up on the seeded generator: the same seed, the same result', () => {
    const run = (seed: number) => {
      const sim = new HorseSim(bay, newHorseState(bay, 0, 0, 0, 0, seed));
      const out: Array<boolean> = [];
      for (let i = 0; i < 6 && !sim.dead; i++) out.push(sim.hit('body', 0.6)!.killed);
      return { out, st: sim.state };
    };
    const a = run(11);
    const b = run(11);
    expect(a).toEqual(b);
    expect(a.st.hits).toBeGreaterThan(0);
    expect(a.st.lastHit).toBe('body');
  });

  it('a body hit wounds more often than it kills; a head hit kills more often', () => {
    const rate = (zone: (typeof HORSE_ZONES)[number]) => {
      let fatal = 0;
      for (let s = 1; s <= 400; s++) {
        const sim = new HorseSim(bay, newHorseState(bay, 0, 0, 0, 0, s));
        if (sim.hit(zone, 1)!.fatal) fatal++;
      }
      return fatal / 400;
    };
    expect(rate('body')).toBeLessThan(0.35);
    expect(rate('body')).toBeGreaterThan(0.15);
    expect(rate('head')).toBeGreaterThan(0.55);
    expect(rate('legs')).toBe(0);
    // Four body hits at volley range (row 29, 50 m = 0.68) are about enough.
    let dead4 = 0;
    for (let s = 1; s <= 200; s++) {
      const sim = new HorseSim(bay, newHorseState(bay, 0, 0, 0, 0, s));
      for (let i = 0; i < 4; i++) sim.hit('body', 0.68);
      if (sim.dead) dead4++;
    }
    expect(dead4 / 200).toBeGreaterThan(0.25);
    expect(dead4 / 200).toBeLessThan(0.8);
  });

  it('death is not a fall: the horse slides to a stop, lies still and never rises', () => {
    const sim = new HorseSim(bay, newHorseState(bay, 0, 0, 0, 0, 3));
    sim.setGait('gallop');
    sim.state.speed = 11;
    for (let i = 0; i < 30; i++) sim.step({ ...NO_HORSE_INTENT, spur: true }, DT, flat);
    expect(sim.kill()).toBe(true);
    expect(sim.kill()).toBe(false);
    const z0 = sim.state.z;
    let rose = false;
    for (let i = 0; i < 60 * 20; i++) {
      const ev = sim.step({ ...NO_HORSE_INTENT, spur: true, paceUp: true }, DT, flat);
      rose ||= ev.rose || ev.fell !== null;
    }
    expect(rose).toBe(false);
    expect(sim.state.falls).toBe(0);
    expect(sim.state.speed).toBe(0);
    expect(sim.dead).toBe(true);
    expect(sim.down).toBe(true);
    // Slid about v^2 / (2 * deathBrake) at most.
    const slid = Math.abs(sim.state.z - z0);
    expect(slid).toBeLessThan(12 ** 2 / (2 * HORSE_HIT.deathBrake) + 0.5);
    expect(slid).toBeGreaterThan(2);
    // A dead horse takes no more hits; the rider motion holds the collapsed seat.
    expect(sim.hit('head', 1)).toBeNull();
    expect(sim.rider().drop).toBeLessThan(-0.9);
  });

  it('wounds slow the top speed; a leg hit at the gallop stumbles without a fall', () => {
    const top = (wounds: number) => {
      const sim = new HorseSim(bay, newHorseState(bay, 0, 0, 0, 0, 5));
      sim.state.wounds = wounds;
      for (let i = 0; i < 60 * 12; i++) sim.step({ ...NO_HORSE_INTENT, spur: true }, DT, flat);
      return sim.state.speed;
    };
    expect(top(0)).toBeCloseTo(11.5, 1);
    expect(top(0.5)).toBeLessThan(11.5 * (1 - HORSE_HIT.woundSlow * 0.5) + 0.05);
    const sim = new HorseSim(bay, newHorseState(bay, 0, 0, 0, 0, 9));
    sim.state.speed = 11;
    const r = sim.hit('legs', 0.5)!;
    expect(r.killed).toBe(false);
    expect(r.stumbled).toBe(true);
    expect(sim.state.stumbles).toBe(1);
    expect(sim.state.falls).toBe(0);
    expect(sim.state.speed).toBeLessThan(11);
  });
});

describe('ball targets (registry)', () => {
  it('one live list per owner; removers take a target out', () => {
    const owner = {};
    const t = { id: 't', cast: () => null, struck: () => undefined };
    const list = ballTargets(owner);
    const off = addBallTarget(owner, t);
    expect(ballTargets(owner)).toBe(list);
    expect(list).toEqual([t]);
    off();
    expect(list).toEqual([]);
    expect(ballTargets({})).toEqual([]);
  });
});

// --- NPC fire into the horse --------------------------------------------------------------

function line(over: Partial<GroupDef> = {}): GroupDef {
  return {
    id: 'g-guard',
    side: 'british',
    unit: 'Test guard',
    character: 'redcoat-line-infantry',
    loadout: ['brown-bess-long'],
    count: 12,
    formation: 'line',
    spawn: { position: { x: 50, y: 0, z: 0 }, headingDeg: 270 },
    behavior: 'volley-by-subdivision',
    ...over,
  };
}

/** Pure world runs: the stream key only. */
function volleyMission(id: string, groups: GroupDef[]): MissionDef {
  const m = sampleMission();
  m.id = id;
  m.environment = { startHour: 12, weather: 'clear', season: 'spring' };
  m.actors = [];
  m.groups = groups;
  return m;
}

/** A valid mission for the host: the sample (its main role rides horse-bay) by day. */
function hostMission(groups: GroupDef[]): MissionDef {
  const m = sampleMission();
  m.environment = { ...m.environment, startHour: 12 };
  m.groups.push(...groups);
  return m;
}

/**
 * A rider on a horse going north (+z is south; heading pi goes +z) past a 12-man line 50 m
 * to the east, or standing in front of it. Returns the horse sim after `seconds`.
 */
function ride(seed: number, opts: { speed: number; seconds: number; z0: number }) {
  const bay = horseProfile('horse-bay');
  const w = new NpcWorld(volleyMission(`horse-exposure-${seed}`, [line()]));
  w.setAlertness(3);
  w.combat.god = true;
  const sim = new HorseSim(bay, newHorseState(bay, 0, opts.z0, Math.PI, 0, seed + 1));
  if (opts.speed > 0) {
    sim.setGait('gallop');
    sim.state.speed = opts.speed;
  }
  const pose: HorsePose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  sim.pose(pose);
  w.combat.targets = [
    {
      id: 'horse',
      cast: (o, d, max) => castHorse(pose, sim.down, o, d, max),
      struck: (part, hit) => {
        if (!sim.dead) sim.hit(zoneOfPart(part) ?? 'body', hit.damage);
      },
    },
  ];
  const cues: PlayerCues = {
    x: 0,
    y: 0,
    z: 0,
    speed: 0,
    crouched: false,
    seat: 'horse',
    active: true,
  };
  let horseHits = 0;
  let riderHits = 0;
  for (let i = 0; i < Math.round(opts.seconds / DT); i++) {
    const before = sim.state.hits ?? 0;
    const intent = opts.speed > 0 ? { ...NO_HORSE_INTENT, spur: true } : NO_HORSE_INTENT;
    sim.step(intent, DT, flat);
    sim.pose(pose);
    // The seat: over the saddle, 1.5 m up.
    cues.x = pose.x + Math.sin(pose.yaw) * 0.15;
    cues.z = pose.z - Math.cos(pose.yaw) * 0.15;
    cues.y = pose.y + 1.5;
    cues.speed = Math.abs(sim.state.speed);
    for (const e of w.step(DT, cues)) if (e.type === 'playerHit') riderHits++;
    horseHits += (sim.state.hits ?? 0) - before;
  }
  return { sim, horseHits, riderHits, shots: w.combat.shots };
}

describe('NPC fire strikes the horse (exposure)', () => {
  it('a volley line puts balls into a standing horse and kills it more often than not', () => {
    let dead = 0;
    let hits = 0;
    const N = 24;
    for (let i = 0; i < N; i++) {
      const r = ride(i, { speed: 0, seconds: 30, z0: 0 });
      if (r.sim.dead) dead++;
      hits += r.horseHits;
      expect(r.shots).toBeGreaterThan(12);
    }
    expect(hits).toBeGreaterThan(N);
    expect(dead / N).toBeGreaterThan(0.5);
  }, 120_000);

  it('galloping past a volley line at 50 m is dangerous but not certain death', () => {
    let dead = 0;
    let hit = 0;
    let balls = 0;
    let rider = 0;
    let shots = 0;
    const N = 80;
    for (let i = 0; i < N; i++) {
      // From 70 m north of the line's front to 70 m south, at the gallop (about 12 s).
      const r = ride(i + 100, { speed: 11.5, seconds: 12, z0: -70 });
      if (r.sim.dead) dead++;
      if (r.horseHits > 0) hit++;
      balls += r.horseHits;
      if (r.riderHits > 0) rider++;
      shots += r.shots;
    }
    // Acceptance is Q-00's to playtest; these bounds catch a broken model. Measured (N = 80,
    // one volley round, about 11.6 shots): horse struck 44 %, horse down 10 %, 0.58 balls
    // in the horse a pass, rider struck 33 %. Standing 30 s (N = 24): down 75 %.
    expect(shots / N).toBeGreaterThan(8);
    expect(hit / N).toBeGreaterThan(0.2);
    expect(balls / N).toBeLessThan(1.5);
    expect(dead / N).toBeGreaterThan(0.03);
    expect(dead / N).toBeLessThan(0.3);
    expect(rider / N).toBeGreaterThan(0.1);
  }, 120_000);
});

// --- Engine: the ridden horse, the mission, checkpoints ----------------------------------

describe('shot down in a mission (engine, NPC fire, seated player)', () => {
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
    let horse: HorseSystem | null = null;
    e.addCommand('horse.mission', () => {
      if (!horse) {
        horse = new HorseSystem(e, { player, groundAt: () => 0 });
        horse.attach();
      }
      return Promise.resolve(missionHorseFor(horse, player));
    });
    e.addCommand('npc.mission', (def, stage) =>
      Promise.resolve(
        attachMissionNpcs(e, def as MissionDef, {
          player,
          ...(typeof stage === 'string' ? { stage } : {}),
        }),
      ),
    );
    const commands = registerMissionCommands(e);
    const hook = createTestHook(e);
    return { e, player, hook, commands, horseOf: () => horse! };
  }
  const state = (e: Engine) => e.command('mission.state') as MissionRuntimeState;
  const view = (e: Engine): HorseStateView => e.state().sections.horse as HorseStateView;

  /** The sample mission (main role rides horse-bay) with a guard line and a loss checkpoint. */
  function mission(): MissionDef {
    const m = hostMission([line({ spawn: { position: { x: 40, y: 0, z: 0 }, headingDeg: 270 } })]);
    m.checkpoints.push({ id: 'cp-down', label: 'On foot' });
    m.triggers.push({
      id: 'tr-down',
      when: { kind: 'stat', stat: 'losses', atLeast: 1 },
      do: [{ do: 'checkpoint', checkpoint: 'cp-down' }],
    });
    return m;
  }

  it('NPC fire drops the horse: the rider is thrown and knocked down, one loss, no remount, checkpoints keep it down', async () => {
    const { e, player, hook, commands, horseOf } = setup();
    const events: string[] = [];
    e.bus.on('horse.hit', (h) => events.push(`hit:${h.zone}`));
    e.bus.on('horse.down', (d) => events.push(`down:${d.ridden}`));
    e.bus.on('horse.thrown', () => events.push('thrown'));
    hook.command('mission.load', mission(), { skipIntro: true, autoHesitate: false });
    const host = commands.current()!;
    await host.horseReady;
    for (let i = 0; i < 20 && !e.hasCommand('npc'); i++) {
      hook.step(1);
      await Promise.resolve();
    }
    expect(e.hasCommand('npc')).toBe(true);
    hook.step(2);
    // The main role's horse waits beside the player; ride it.
    expect(view(e).present).toBe(true);
    hook.command('horse.mount', true);
    hook.step(2);
    expect(view(e).mounted).toBe(true);
    hook.command('npc', 'god', true);
    hook.command('npc', 'alertness', 3);

    let k = 0;
    for (; k < 60 * 90 && !view(e).dead; k++) hook.step(1);
    expect(view(e).dead, `after ${k} steps: ${events.join(' ')}`).toBe(true);
    expect(events).toContain('down:true');
    expect(events.filter((s) => s.startsWith('down')).length).toBe(1);
    // Still in the saddle while the horse goes down; then thrown clear, locked.
    expect(player.seat?.kind).toBe('horse');
    hook.step(Math.ceil(HORSE_HIT.throwDelay * 60) + 1);
    expect(player.seat).toBeNull();
    expect(events).toContain('thrown');
    expect(e.controls.sources()).toContain(HORSE_THROWN_LOCK);
    expect(e.controls.moveLocked).toBe(true);
    expect(e.controls.lookLocked).toBe(true);
    hook.step(Math.ceil(HORSE_HIT.lookLockSeconds * 60) + 1);
    expect(e.controls.lookLocked).toBe(false);
    expect(e.controls.moveLocked).toBe(true);
    hook.step(Math.ceil(HORSE_HIT.lockSeconds * 60));
    expect(e.controls.sources()).not.toContain(HORSE_THROWN_LOCK);
    expect(e.controls.moveLocked).toBe(false);
    // Clear of the carcass, on the off side.
    const f = player.controller.state.feet;
    const hv = view(e);
    expect(Math.hypot(f.x - hv.pos[0], f.z - hv.pos[2])).toBeGreaterThan(1);

    // One loss; the death is not a fall; on foot.
    hook.step(2);
    expect(view(e).falls).toBe(0);
    expect(state(e).stats.losses).toBe(1);
    expect(state(e).facts.mounted).toBe(false);
    // No remount, even forced; E beside it does nothing.
    expect(horseOf().mount(true)).toBe(false);
    hook.input([{ steps: 2, hold: ['interact'] }, { steps: 4 }]);
    hook.step(6);
    expect(view(e).mounted).toBe(false);

    // The loss trigger took a checkpoint with the dead horse in it.
    const cp = hook.command('mission.lastCheckpoint') as CheckpointData;
    expect(cp.checkpointId).toBe('cp-down');
    const saved = JSON.parse(JSON.stringify(cp.world.systems[HORSE_SYSTEM_KEY])) as HorseSave;
    expect(saved.state.dead).toBe(true);

    // Restore: the horse is still down, still dead, riderless; the loss is not counted again.
    hook.step(120);
    hook.mission.restore(cp);
    // A checkpoint taken while the horse was going down replays the rest of the throw.
    hook.step(60);
    const v = view(e);
    expect(v.present).toBe(true);
    expect(v.dead).toBe(true);
    expect(v.mounted).toBe(false);
    expect(v.pos[0]).toBeCloseTo(saved.state.x, 3);
    expect(v.pos[2]).toBeCloseTo(saved.state.z, 3);
    hook.step(120);
    expect(state(e).stats.losses).toBe(1);
    expect(events.filter((s) => s.startsWith('down')).length).toBe(1);
    expect(horseOf().mount(true)).toBe(false);
  }, 120_000);

  it('debug ops: hit a zone, kill, zones and blood flags; a riderless horse is no target by default', async () => {
    const { e, hook, commands, horseOf } = setup();
    const m = hostMission([]);
    hook.command('mission.load', m, { skipIntro: true, autoHesitate: false });
    await commands.current()!.horseReady;
    hook.step(2);
    const h = horseOf();
    // Riderless: NPC balls pass through (the default), the dead carcass stops them.
    const at = view(e).pos;
    const ray = [[at[0] + 20, at[1] + 1.2, at[2]], [-1, 0, 0], 50] as const;
    expect(hook.command('horse', 'cast', ...ray)).toBeNull();
    hook.command('horse', 'tuning', { riderlessTarget: true });
    expect((hook.command('horse', 'cast', ...ray) as { zone: string }).zone).toBe('body');
    hook.command('horse', 'tuning', { riderlessTarget: false });

    const r = hook.command('horse', 'hit', 'legs', 0.5) as { zone: string; killed: boolean };
    expect(r.zone).toBe('legs');
    expect(r.killed).toBe(false);
    expect(view(e).hits).toBe(1);
    expect(hook.command('horse', 'zones', true)).toBe(true);
    expect(view(e).zones).toBe(true);
    // E-17: blood is the engine's gore flag, on by default (BRIEF); the horse op is an alias.
    expect(view(e).blood).toBe(true);
    expect(hook.command('horse', 'blood', false)).toBe(false);
    expect(hook.command('gore', 'state')).toEqual({ blood: false });
    expect(hook.command('horse', 'blood', true)).toBe(true);
    hook.command('horse', 'kill');
    expect(view(e).dead).toBe(true);
    hook.step(2);
    // Riderless and dead: still the player's horse, one loss.
    expect(state(e).stats.losses).toBe(1);
    expect(hook.command('horse', 'hit', 'head')).toBeNull();
    expect(h.mount(true)).toBe(false);
    expect(() => hook.command('horse', 'nope')).toThrow();
  });

  it('a save made before E-10b restores as a live horse', () => {
    const { e, hook, horseOf } = setup();
    void hook.command('horse.mission');
    const h = horseOf();
    h.place({ x: 3, z: 4 });
    const save = h.capture()!;
    const old = structuredClone(save) as HorseSave;
    for (const k of ['wounds', 'hits', 'lastHit', 'dead', 'deadFor'] as const) delete old.state[k];
    h.restore(old);
    expect(view(e).dead).toBe(false);
    expect(view(e).wounds).toBe(0);
    expect(h.command('hit', ['body', 0.1])).not.toBeNull();
  });
});
