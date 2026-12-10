import { describe, expect, it } from 'vitest';
import { M10 as m10MidnightRide } from '../../src/missions/data/m10-midnight-ride';
import type { GroupDef, MissionDef } from '../../src/missions/schema';
import {
  makeRoute,
  nextPointS,
  pointAt,
  closestS,
  inZoneShape,
} from '../../src/gameplay/npc/geometry';
import {
  CHALLENGE_SECONDS,
  COOLDOWN_SECONDS,
  DEFAULT_PATROL_PAUSE,
  METER,
  PACE_SPEED,
  hostile,
} from '../../src/gameplay/npc/npc-tuning';
import {
  ambientAt,
  angleDiff,
  gaitOf,
  headingTo,
  inCone,
  sightRange,
  stepMeter,
  visibility,
  type PlayerCues,
} from '../../src/gameplay/npc/perception';
import { NpcWorld, memberSlots, type NpcEvent } from '../../src/gameplay/npc/npc-world';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;
const DEG = Math.PI / 180;

function cues(over: Partial<PlayerCues> = {}): PlayerCues {
  return { x: 500, y: 0, z: 500, speed: 0, crouched: false, seat: null, active: true, ...over };
}

/** A night mission with one sentry facing north at the origin and a square patrol loop. */
function testMission(edit: (m: MissionDef) => void = () => undefined): MissionDef {
  const m = sampleMission();
  m.environment = { startHour: 22, weather: 'clear', season: 'spring' };
  m.map.zones.push({ id: 'z-yard', shape: 'circle', center: { x: 0, y: 0, z: -20 }, radius: 8 });
  m.map.paths.push({
    id: 'p-square',
    points: [
      { x: 100, y: 0, z: 0 },
      { x: 110, y: 0, z: 0 },
      { x: 110, y: 0, z: 10 },
      { x: 100, y: 0, z: 10 },
    ],
    loop: true,
  });
  m.actors = [
    {
      id: 'sentry',
      name: 'A sentry',
      character: 'redcoat-sergeant',
      side: 'british',
      spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 0 },
      behavior: 'guard:z-yard',
    },
  ];
  m.groups = [];
  edit(m);
  return m;
}

function run(
  world: NpcWorld,
  seconds: number,
  player: PlayerCues | ((t: number) => PlayerCues),
): NpcEvent[] {
  const out: NpcEvent[] = [];
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    const p = typeof player === 'function' ? player(i * DT) : player;
    out.push(...world.step(DT, p));
  }
  return out;
}

describe('NPC perception math', () => {
  it('reads the gait from speed, crouch and seat', () => {
    expect(gaitOf({ speed: 0, crouched: false, seat: null })).toBe('still');
    expect(gaitOf({ speed: 1.8, crouched: false, seat: null })).toBe('walk');
    expect(gaitOf({ speed: 4.4, crouched: false, seat: null })).toBe('run');
    expect(gaitOf({ speed: 1, crouched: true, seat: null })).toBe('crouch');
    expect(gaitOf({ speed: 6, crouched: false, seat: 'horse' })).toBe('horse-fast');
    expect(gaitOf({ speed: 1, crouched: false, seat: 'horse' })).toBe('horse-slow');
  });

  it('M10 cast table: at night a walker is seen within 12 m, lit or running within 25 m', () => {
    const night = ambientAt('1775-04-18', 42.36, 22, 'clear');
    expect(night).toBeCloseTo(0.1, 2);
    expect(sightRange(25, night, 'walk', 'clear', 0)).toBeCloseTo(12, 0);
    expect(sightRange(25, night, 'run', 'clear', 0)).toBeCloseTo(25, 5);
    expect(sightRange(25, 1, 'walk', 'clear', 0)).toBeCloseTo(25, 5);
    // Crouching in the dark: about a quarter of the range.
    expect(sightRange(25, night, 'crouch', 'clear', 0)).toBeLessThan(7);
    expect(sightRange(25, night, 'walk', 'fog', 0)).toBeLessThan(8);
    expect(visibility(night, 'still')).toBeLessThan(visibility(night, 'walk'));
    const noon = ambientAt('1775-04-18', 42.36, 12, 'clear');
    expect(noon).toBe(1);
    expect(ambientAt('1775-04-18', 42.36, 12, 'overcast')).toBeCloseTo(0.75, 5);
  });

  it('vision cone: range, half angle, touch range behind', () => {
    const fov = 40 * DEG;
    // NPC at origin facing north (-z).
    expect(inCone(0, 0, 0, 25, fov, 0, -20).inside).toBe(true);
    expect(inCone(0, 0, 0, 25, fov, 0, -26).inside).toBe(false);
    expect(inCone(0, 0, 0, 25, fov, 15, -10).inside).toBe(false); // 56 degrees off
    expect(inCone(0, 0, 0, 25, fov, 5, -10).inside).toBe(true); // 26.6 degrees off
    expect(inCone(0, 0, 0, 25, fov, 0, 1).inside).toBe(true); // touch range
    expect(inCone(0, 0, 0, 25, fov, 0, 3).inside).toBe(false); // behind
    expect(inCone(0, 0, Math.PI / 2, 25, fov, 10, 0).inside).toBe(true); // facing east
    expect(headingTo(0, 0, 10, 0)).toBeCloseTo(Math.PI / 2, 9);
    expect(angleDiff(0.1, 2 * Math.PI - 0.1)).toBeCloseTo(0.2, 9);
  });

  it('detection meter: fills while seen, hearing alone stops short, drains after the grace', () => {
    let m = { meter: 0, since: 0 };
    for (let i = 0; i < 60; i++) m = stepMeter(m.meter, m.since, 1, 0, 0, 1 / 60);
    expect(m.meter).toBeCloseTo(1, 5);
    m = { meter: 0, since: 0 };
    for (let i = 0; i < 600; i++) m = stepMeter(m.meter, m.since, 0, 0.5, 0, 1 / 60);
    expect(m.meter).toBeCloseTo(METER.hearCap, 5);
    const before = m.meter;
    for (let i = 0; i < 60; i++) m = stepMeter(m.meter, m.since, 0, 0, 0, 1 / 60);
    expect(m.meter).toBe(before); // still inside the grace
    for (let i = 0; i < 120; i++) m = stepMeter(m.meter, m.since, 0, 0, 0, 1 / 60);
    expect(m.meter).toBeLessThan(before);
    // Alertness speeds the fill.
    const calm = stepMeter(0, 0, 1, 0, 0, 0.1).meter;
    const alert = stepMeter(0, 0, 1, 0, 3, 0.1).meter;
    expect(alert).toBeGreaterThan(calm);
  });

  it('only crown sides challenge rebels and civilians (and the reverse)', () => {
    expect(hostile('british', 'patriot')).toBe(true);
    expect(hostile('patriot', 'british')).toBe(true);
    expect(hostile('civilian', 'patriot')).toBe(false);
    expect(hostile('british', 'british')).toBe(false);
    expect(hostile('loyalist', 'civilian')).toBe(true);
  });
});

describe('NPC routes and zones', () => {
  it('route arc lengths, points and the next point ahead', () => {
    const r = makeRoute({
      id: 'p',
      points: [
        { x: 0, y: 0, z: 0 },
        { x: 10, y: 0, z: 0 },
        { x: 10, y: 0, z: 10 },
      ],
      loop: true,
    });
    expect(r.total).toBeCloseTo(20 + Math.SQRT2 * 10, 9);
    expect(pointAt(r, 5)).toMatchObject({ x: 5, z: 0 });
    expect(pointAt(r, 5).heading).toBeCloseTo(Math.PI / 2, 9);
    expect(nextPointS(r, 0, 1)).toBe(10);
    expect(nextPointS(r, 10, 1)).toBe(20);
    expect(nextPointS(r, 25, 1)).toBeCloseTo(r.total, 9);
    expect(closestS(r, 10.5, 5)).toBeCloseTo(15, 9);
  });

  it('zone shapes: circle, turned box, polygon', () => {
    expect(
      inZoneShape({ id: 'c', shape: 'circle', center: { x: 0, y: 0, z: 0 }, radius: 5 }, 3, 0, 3),
    ).toBe(true);
    const box = {
      id: 'b',
      shape: 'box' as const,
      center: { x: 0, y: 0, z: 0 },
      size: { x: 2, y: 2, z: 10 },
      headingDeg: 90,
    };
    expect(inZoneShape(box, 4, 0, 0)).toBe(true);
    expect(inZoneShape(box, 0, 0, 4)).toBe(false);
    const poly = {
      id: 'p',
      shape: 'polygon' as const,
      points: [
        { x: 0, z: 0 },
        { x: 10, z: 0 },
        { x: 0, z: 10 },
      ],
    };
    expect(inZoneShape(poly, 2, 0, 2)).toBe(true);
    expect(inZoneShape(poly, 8, 0, 8)).toBe(false);
  });

  it('formation slots: line abreast, patrol in file, crowd seeded and stable', () => {
    const g: GroupDef = {
      id: 'g',
      side: 'british',
      unit: 'u',
      character: 'c',
      count: 3,
      formation: 'line',
      spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 0 },
      behavior: 'idle',
    };
    expect(memberSlots(g).map((p) => Math.round(p.x * 10) / 10)).toEqual([-0.9, 0, 0.9]);
    const file = memberSlots({ ...g, formation: 'patrol' });
    expect(file[2]!.z).toBeCloseTo(3.2, 9); // behind (south) when facing north
    const crowd = memberSlots({ ...g, formation: 'crowd', count: 6 });
    expect(memberSlots({ ...g, formation: 'crowd', count: 6 })).toEqual(crowd);
  });
});

describe('NPC world: patrols', () => {
  it('walks a looped route at the pace and stands at each point', () => {
    const w = new NpcWorld(
      testMission((m) => {
        m.actors[0]!.behavior = 'patrol:p-square';
        m.actors[0]!.spawn.position = { x: 100, y: 0, z: 0 };
      }),
    );
    const a = w.agent('sentry')!;
    expect(a.mode).toBe('patrol');
    expect(a.speed).toBe(PACE_SPEED.quick);
    // 10 m leg at 1.2 m/s = 8.33 s, then the pause.
    run(w, 8.5, cues());
    expect(a.st.x).toBeCloseTo(110, 3);
    expect(a.st.wait).toBeGreaterThan(0);
    run(w, DEFAULT_PATROL_PAUSE, cues());
    expect(a.st.z).toBeGreaterThan(0.1);
    // A whole lap (40 m + 4 pauses) comes back to the start.
    const lap = 40 / PACE_SPEED.quick + 4 * DEFAULT_PATROL_PAUSE;
    const w2 = new NpcWorld(
      testMission((m) => {
        m.actors[0]!.behavior = 'patrol:p-square';
        m.actors[0]!.spawn.position = { x: 100, y: 0, z: 0 };
      }),
    );
    run(w2, lap - 0.05, cues());
    const b = w2.agent('sentry')!;
    expect(Math.hypot(b.st.x - 100, b.st.z)).toBeLessThan(0.2);
  });

  it('uses the data tuning: pace and pause', () => {
    const w = new NpcWorld(
      testMission((m) => {
        m.actors[0]!.behavior = 'patrol:p-square';
        m.actors[0]!.spawn.position = { x: 100, y: 0, z: 0 };
        m.actors[0]!.npc = { pace: 'slow', pause: 0, sight: 30, fovDeg: 60 };
      }),
    );
    const a = w.agent('sentry')!;
    expect(a.speed).toBe(PACE_SPEED.slow);
    expect(a.pause).toBe(0);
    expect(a.sight).toBe(30);
    expect(a.fov).toBeCloseTo(60 * DEG, 9);
    run(w, 10, cues());
    expect(a.st.x).toBeCloseTo(107.6, 1);
  });

  it('a patrol group walks in file behind its leader', () => {
    const w = new NpcWorld(
      testMission((m) => {
        m.groups = [
          {
            id: 'g-file',
            side: 'british',
            unit: 'Foot patrol',
            character: 'redcoat-line-infantry',
            count: 4,
            formation: 'patrol',
            spawn: { position: { x: 100, y: 0, z: 0 }, headingDeg: 90 },
            behavior: 'patrol:p-square',
          },
        ];
      }),
    );
    run(w, 5, cues());
    const lead = w.agent('g-file#0')!;
    const last = w.agent('g-file#3')!;
    expect(lead.st.x).toBeCloseTo(106, 1);
    // 3 places back (4.8 m) on the loop.
    expect(Math.hypot(last.st.x - lead.st.x, last.st.z - lead.st.z)).toBeCloseTo(4.8, 1);
  });

  it('an open route is walked back and forth; a ride stops at its end', () => {
    const w = new NpcWorld(
      testMission((m) => {
        m.actors[0]!.behavior = 'patrol:p-road';
        m.actors[0]!.spawn.position = { x: 100, y: 0, z: -250 };
        m.actors[0]!.npc = { pause: 0 };
        m.actors.push({
          ...m.actors[0]!,
          id: 'rider',
          behavior: 'ride:p-road',
          mount: 'horse-officer',
          npc: {},
        });
      }),
    );
    // 150 m road: the rider canters it in 25 s and stops; the walker turns back after 125 s.
    run(w, 30, cues());
    const rider = w.agent('rider')!;
    expect(rider.st.z).toBeCloseTo(-400, 3);
    expect(rider.st.arrived).toBe(true);
    run(w, 110, cues());
    const walker = w.agent('sentry')!;
    expect(walker.st.dir).toBe(-1);
  });

  it('a behavior change mid-mission walks to the route first', () => {
    const w = new NpcWorld(testMission());
    w.setBehavior('sentry', 'patrol:p-square');
    const a = w.agent('sentry')!;
    expect(a.st.joining).toBe(true);
    run(w, 2, cues());
    expect(a.st.x).toBeGreaterThan(1);
    run(w, 90, cues());
    expect(a.st.joining).toBe(false);
  });

  it('unknown behaviors stand idle and are reported once', () => {
    const seen: string[] = [];
    const w = new NpcWorld(
      testMission((m) => {
        m.actors[0]!.behavior = 'dance';
        m.actors.push({ ...m.actors[0]!, id: 'b', behavior: 'juggle:z-yard' });
        m.actors.push({ ...m.actors[0]!, id: 'c', behavior: 'juggle:z-yard' });
      }),
      { onUnsupported: (n) => seen.push(n) },
    );
    expect(() => run(w, 2, cues({ x: 0, z: -5 }))).not.toThrow();
    expect(seen).toEqual(['dance', 'juggle']);
    expect(w.agent('b')!.mode).toBe('none');
    expect(w.agent('b')!.st.x).toBe(0);
  });
});

describe('NPC world: detection and the challenge', () => {
  const walker = (x: number, z: number): PlayerCues => cues({ x, z, speed: 1.8 });

  it('a walker 9 m in front at night is spotted, challenged, then let go with a cooldown', () => {
    const w = new NpcWorld(testMission());
    const events = run(w, 3, walker(0, -9));
    const a = w.agent('sentry')!;
    expect(events).toContainEqual({ type: 'spotted', by: 'sentry', on: true });
    expect(events.some((e) => e.type === 'challenge' && e.npc === 'sentry')).toBe(true);
    expect(a.st.alert).toBe('challenge');
    expect(w.spotting().has('sentry')).toBe(true);
    const after = run(w, CHALLENGE_SECONDS, walker(0, -9));
    expect(after).toContainEqual({ type: 'spotted', by: 'sentry', on: false });
    expect(a.st.cool).toBeGreaterThan(0);
    // During the cooldown the meter stops short of a spot.
    run(w, COOLDOWN_SECONDS - 5, walker(0, -9));
    expect(a.st.alert).not.toBe('challenge');
    expect(a.st.meter).toBeLessThanOrEqual(METER.hearCap);
    run(w, 8, walker(0, -9));
    expect(a.st.alert).toBe('challenge');
  });

  it('stays hidden when crouched in the dark at the same place, and when outside the cone', () => {
    const crouched = new NpcWorld(testMission());
    const e1 = run(crouched, 10, cues({ x: 0, z: -9, crouched: true, speed: 0.8 }));
    expect(e1.some((e) => e.type === 'spotted')).toBe(false);
    expect(crouched.agent('sentry')!.st.meter).toBe(0);
    const behind = new NpcWorld(testMission());
    const e2 = run(behind, 10, cues({ x: 0, z: 9, crouched: true, speed: 0.8 }));
    expect(e2.some((e) => e.type === 'spotted')).toBe(false);
  });

  it('a walker at 15 m is not seen at night, but is when a lantern lights them', () => {
    const dark = new NpcWorld(testMission());
    expect(run(dark, 10, walker(0, -15)).some((e) => e.type === 'spotted')).toBe(false);
    const lit = new NpcWorld(testMission());
    lit.lights.push({ x: 0, z: -15 });
    expect(run(lit, 10, walker(0, -15)).some((e) => e.type === 'spotted')).toBe(true);
    expect(lit.playerLight).toBe(1);
  });

  it('by day the same walker at 20 m is spotted; walls (line of sight) hide them', () => {
    const day = new NpcWorld(testMission((m) => (m.environment.startHour = 12)));
    expect(run(day, 10, walker(0, -20)).some((e) => e.type === 'spotted')).toBe(true);
    const wall = new NpcWorld(
      testMission((m) => (m.environment.startHour = 12)),
      { sightLine: () => 0 },
    );
    expect(run(wall, 10, walker(0, -20)).some((e) => e.type === 'spotted')).toBe(false);
  });

  it('a runner behind the sentry is heard: it turns, then sees and spots them', () => {
    const w = new NpcWorld(testMission());
    const a = w.agent('sentry')!;
    const events = run(w, 6, cues({ x: 0, z: 8, speed: 4.4 }));
    expect(events.some((e) => e.type === 'suspicious')).toBe(true);
    expect(Math.abs(angleDiff(a.st.heading, Math.PI))).toBeLessThan(0.2);
    expect(events).toContainEqual({ type: 'spotted', by: 'sentry', on: true });
  });

  it('a shot nearby makes a sentry suspicious and turn toward it', () => {
    const w = new NpcWorld(testMission());
    w.noise(30, 0);
    run(w, 1, cues());
    const a = w.agent('sentry')!;
    expect(a.st.alert).toBe('suspicious');
    expect(Math.abs(angleDiff(a.st.heading, Math.PI / 2))).toBeLessThan(0.1);
  });

  it('civilians and friends never spot; senses rest while the player is held', () => {
    const friend = new NpcWorld(testMission((m) => (m.actors[0]!.side = 'patriot')));
    expect(run(friend, 5, walker(0, -5)).some((e) => e.type === 'spotted')).toBe(false);
    const held = new NpcWorld(testMission());
    expect(
      run(held, 5, cues({ x: 0, z: -5, speed: 1.8, active: false })).length,
    ).toBeGreaterThanOrEqual(0);
    expect(held.agent('sentry')!.st.meter).toBe(0);
  });

  it('a patrol group halts as one while a member challenges, and is spotted by its group id', () => {
    const w = new NpcWorld(
      testMission((m) => {
        m.actors = [];
        m.groups = [
          {
            id: 'g-file',
            side: 'british',
            unit: 'Foot patrol',
            character: 'redcoat-line-infantry',
            count: 3,
            formation: 'patrol',
            spawn: { position: { x: 100, y: 0, z: 0 }, headingDeg: 90 },
            behavior: 'patrol:p-square',
          },
        ];
      }),
    );
    // Stand in the leader's way at (106, 0), a little ahead of where it will be.
    const events = run(w, 4, walker(108, 0));
    expect(events).toContainEqual({ type: 'spotted', by: 'g-file', on: true });
    const x = w.agent('g-file#0')!.st.x;
    run(w, 2, walker(108, 0));
    expect(w.agent('g-file#0')!.st.x).toBeCloseTo(x, 6);
    // The rear man halts with the file too.
    const rear = w.agent('g-file#2')!;
    const rz = rear.st.z;
    const rx = rear.st.x;
    run(w, 1, walker(108, 0));
    expect(Math.hypot(rear.st.x - rx, rear.st.z - rz)).toBeLessThan(1e-6);
  });

  it('stop-travellers walks up to a challenged traveller inside its zone and goes back after', () => {
    const w = new NpcWorld(
      testMission((m) => {
        m.actors[0]!.behavior = 'stop-travellers:z-yard';
        m.actors[0]!.mount = 'horse-officer';
      }),
    );
    const a = w.agent('sentry')!;
    run(w, 4, walker(0, -11));
    expect(a.st.alert).toBe('challenge');
    run(w, 3, walker(0, -11));
    expect(a.st.z).toBeLessThan(-5);
    expect(Math.hypot(a.st.x, a.st.z + 11)).toBeGreaterThan(2.9);
    run(w, 40, cues());
    expect(Math.hypot(a.st.x, a.st.z)).toBeLessThan(0.2);
  });
});

describe('NPC world: zones, stages and checkpoints', () => {
  it('reports the player, actors and groups entering and leaving zones', () => {
    const w = new NpcWorld(
      testMission((m) => {
        m.groups = [
          {
            id: 'g-file',
            side: 'british',
            unit: 'Foot patrol',
            character: 'redcoat-line-infantry',
            count: 2,
            formation: 'patrol',
            spawn: { position: { x: 0, y: 0, z: -20 }, headingDeg: 0 },
            behavior: 'idle',
          },
        ];
      }),
    );
    const first = run(w, DT, cues({ x: 0, z: -20 }));
    expect(first).toContainEqual({ type: 'zone', zone: 'z-yard', who: 'player', inside: true });
    expect(first).toContainEqual({ type: 'zone', zone: 'z-yard', who: 'g-file', inside: true });
    expect(first.some((e) => e.type === 'zone' && e.who === 'sentry')).toBe(false);
    const left = run(w, DT, cues({ x: 0, z: 0 }));
    expect(left).toEqual([{ type: 'zone', zone: 'z-yard', who: 'player', inside: false }]);
    w.despawnGroup('g-file');
    expect(run(w, DT, cues())).toContainEqual({
      type: 'zone',
      zone: 'z-yard',
      who: 'g-file',
      inside: false,
    });
  });

  it('spawnGroup adds a later group; casualties stop an NPC', () => {
    const w = new NpcWorld(sampleMission());
    expect(w.agents.map((a) => a.id)).toEqual(['friend']);
    w.spawnGroup('g-patrol');
    expect(w.agents.filter((a) => a.group === 'g-patrol')).toHaveLength(4);
    w.casualty('g-patrol', 'dead', 2);
    expect(w.agents.filter((a) => a.st.dead)).toHaveLength(2);
    const x = w.agent('g-patrol#0')!.st.z;
    run(w, 2, cues());
    expect(w.agent('g-patrol#0')!.st.z).toBe(x);
  });

  it('a checkpoint round trip restores every NPC exactly (JSON too)', () => {
    const make = () =>
      new NpcWorld(
        testMission((m) => {
          m.groups = [
            {
              id: 'g-file',
              side: 'british',
              unit: 'Foot patrol',
              character: 'redcoat-line-infantry',
              count: 3,
              formation: 'patrol',
              spawn: { position: { x: 100, y: 0, z: 0 }, headingDeg: 90 },
              behavior: 'patrol:p-square',
            },
          ];
        }),
      );
    const path = (t: number): PlayerCues => cues({ x: 104 + t * 0.5, z: -6, speed: 1.8 });
    const a = make();
    run(a, 7.3, path);
    a.setBehavior('sentry', 'patrol:p-square');
    a.setHour(5, 30);
    run(a, 1.1, path);
    const save = JSON.parse(JSON.stringify(a.capture())) as ReturnType<NpcWorld['capture']>;
    const tail = (w: NpcWorld) => {
      const ev = run(w, 9, (t) => path(t + 8.4));
      return { ev, cap: w.capture() };
    };
    const ref = tail(a);
    const b = make();
    run(b, 3, cues()); // a different history, then the restore
    b.restore(save);
    const got = tail(b);
    expect(got.cap).toEqual(ref.cap);
    expect(got.ev).toEqual(ref.ev);
    expect(save.behaviors).toEqual({ sentry: 'patrol:p-square' });
  });

  it('a stage change takes the old NPCs away (zone exits) and brings the stage cast', () => {
    const m = m10MidnightRide;
    const w = new NpcWorld(m);
    expect(w.agents.some((a) => a.actor === 'sergeant')).toBe(true);
    expect(w.agents.some((a) => a.actor === 'mitchell')).toBe(false);
    run(w, DT, cues());
    const inside = [...w.zoneMembers().values()].reduce((n, s) => n + s.size, 0);
    expect(inside).toBeGreaterThan(0);
    w.enterStage('s-ride');
    const exits = w.drainEvents().filter((e) => e.type === 'zone' && !e.inside);
    expect(exits.length).toBe(inside);
    expect(w.agents.some((a) => a.actor === 'mitchell')).toBe(true);
    expect(w.hour).toBe(23);
  });
});

describe('NPC world on M10', () => {
  it('builds stage 1, walks both street patrols, and the patrols stay in their street zones', () => {
    const names: string[] = [];
    const w = new NpcWorld(m10MidnightRide, { onUnsupported: (n) => names.push(n) });
    const p1 = w.agent('g-patrol-1#0')!;
    expect(p1.mode).toBe('patrol');
    expect(w.agents.filter((a) => a.group === 'g-patrol-2')).toHaveLength(4);
    const start = { x: p1.st.x, z: p1.st.z };
    const events = run(w, 60, cues({ x: -400, z: -500 }));
    expect(Math.hypot(p1.st.x - start.x, p1.st.z - start.z)).toBeGreaterThan(5);
    expect(w.zoneMembers().get('z-street-a')?.has('g-patrol-1')).toBe(true);
    expect(w.zoneMembers().get('z-street-b')?.has('g-patrol-2')).toBe(true);
    expect(events.some((e) => e.type === 'spotted')).toBe(false);
    // E-11b: every behaviour M10 names is built.
    expect(names).toEqual([]);
  });
});
