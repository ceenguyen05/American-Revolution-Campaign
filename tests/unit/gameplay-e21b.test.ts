/**
 * E-21b: the rest of the engine checks the M16 to M24 scripts raised.
 *   1. `GroupDef.mount`: mounted groups (M20 dragoons).
 *   2. Mission meters: a heat or thirst gauge mission data reads (M19).
 *   3. `ring` formation and per-group `holdFire` (M16 circle and coat ruse, M23).
 *   4. `ActorDef.initial: false` and `spawnActor` / `despawnActor` (M16 Old Smoke, M24 suite).
 *   5. The player's rifle (M17).
 *   6. M24 requests: `present-arms`, orders to part of a group, per-group character pools.
 */
import { describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { createTestHook } from '../../src/core/test-hook';
import { Rng } from '../../src/core/rng';
import { MissionHost } from '../../src/gameplay/mission/mission-host';
import { NpcWorld, memberSlots, type NpcEvent } from '../../src/gameplay/npc/npc-world';
import type { NpcAgentView } from '../../src/gameplay/npc/npc-system';
import { MOUNT_SPREAD, PACE_SPEED, RING_MIN_RADIUS } from '../../src/gameplay/npc/npc-tuning';
import { ringRadius } from '../../src/gameplay/npc/npc-tactics';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { Musket, type MusketInput } from '../../src/gameplay/weapons/musket';
import {
  FIREARMS,
  MUSKET_TUNING,
  firearmInLoadout,
} from '../../src/gameplay/weapons/musket-tuning';
import type { MusketStateView } from '../../src/gameplay/weapons/player-musket';
import { SLICE_ITEMS } from '../../src/missions/data/registries';
import { BEHAVIORS_V1 } from '../../src/missions/registries';
import { MissionRuntime } from '../../src/missions/runtime';
import type { CheckpointData } from '../../src/missions/runtime-api';
import {
  parseMemberSelector,
  type ActorDef,
  type GroupDef,
  type MissionDef,
} from '../../src/missions/schema';
import { validateMission } from '../../src/missions/validate';
import { FakeHost } from './fixtures/fake-mission-host';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;

const errorsOf = (m: MissionDef): string[] =>
  validateMission(m).errors.map((e) => `${e.path}: ${e.message}`);
const warningsOf = (m: MissionDef): string[] =>
  validateMission(m).warnings.map((e) => `${e.path}: ${e.message}`);

function cues(over: Partial<PlayerCues> = {}): PlayerCues {
  return { x: 0, y: 0, z: -500, speed: 0, crouched: false, seat: null, active: true, ...over };
}

function run(
  w: NpcWorld,
  seconds: number,
  p: PlayerCues = cues(),
): Array<NpcEvent & { t: number }> {
  const out: Array<NpcEvent & { t: number }> = [];
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) for (const e of w.step(DT, p)) out.push({ ...e, t: i * DT });
  return out;
}

function group(over: Partial<GroupDef> & Pick<GroupDef, 'id' | 'side'>): GroupDef {
  return {
    unit: 'Test',
    character: over.side === 'british' ? 'redcoat-line-infantry' : 'militia-man',
    loadout: over.side === 'british' ? ['brown-bess-long'] : ['militia-musket'],
    count: 6,
    formation: 'line',
    spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 270 },
    behavior: 'line-hold',
    ...over,
  };
}

function fight(groups: GroupDef[], edit: (m: MissionDef) => void = () => undefined): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.id = 'e21b-test';
  m.environment = { startHour: 12, weather: 'clear', season: 'spring' };
  m.actors = [];
  m.groups = groups;
  m.map.markers.push({ id: 'm-west', label: 'West', at: { x: -30, y: 0, z: 0 } });
  m.map.markers.push({ id: 'm-clerk', label: 'Clerk', at: { x: 40, y: 0, z: 40 } });
  edit(m);
  return m;
}

type Fired = Extract<NpcEvent, { type: 'fired' }> & { t: number };
const fired = (ev: Array<NpcEvent & { t: number }>): Fired[] =>
  ev.filter((e): e is Fired => e.type === 'fired');
const by = (ev: Array<NpcEvent & { t: number }>, prefix: string): number =>
  fired(ev).filter((f) => f.npc.startsWith(prefix)).length;

/** A patriot line at the origin and a British line `d` m west facing it, at combat alertness. */
function twoLines(d = 40, over: Partial<GroupDef> = {}, foe: Partial<GroupDef> = {}): NpcWorld {
  const w = new NpcWorld(
    fight([
      group({ id: 'g-pat', side: 'patriot', count: 6, ...over }),
      group({
        id: 'g-brit',
        side: 'british',
        count: 6,
        spawn: { position: { x: -d, y: 0, z: 0 }, headingDeg: 90 },
        ...foe,
      }),
    ]),
  );
  w.setAlertness(3);
  return w;
}

const withActions = (...actions: unknown[]): MissionDef => {
  const m = sampleMission();
  m.triggers.push({
    id: 'tr-e21b',
    when: { kind: 'interact', target: 'friend' },
    do: actions as never,
  });
  return m;
};

// ---------------------------------------------------------------------------
// 1. Mounted groups
// ---------------------------------------------------------------------------

describe('GroupDef.mount: schema and validator', () => {
  it('accepts a known mount and rejects an unknown one', () => {
    const m = sampleMission();
    m.groups.push(group({ id: 'g-dragoons', side: 'british', mount: 'horse-bay' }));
    expect(errorsOf(m)).toEqual([]);
    m.groups[1]!.mount = 'horse-grey';
    expect(errorsOf(m)).toEqual(['groups[1].mount: unknown mount "horse-grey"']);
  });

  it('a mounts registry replaces the default list', () => {
    const m = sampleMission();
    m.groups.push(group({ id: 'g-dragoons', side: 'british', mount: 'horse-grey' }));
    // The sample role rides horse-bay, so the replacement list has to carry it too.
    const r = validateMission(m, { mounts: ['horse-grey', 'horse-bay'] }).errors;
    expect(r).toEqual([]);
    const bad = validateMission(m, { mounts: ['horse-bay'] }).errors;
    expect(bad.map((e) => e.path)).toEqual(['groups[1].mount']);
  });
});

describe('mounted groups in the NPC world', () => {
  const horsemen = (over: Partial<GroupDef> = {}): GroupDef =>
    group({
      id: 'g-horse',
      side: 'british',
      count: 4,
      mount: 'horse-bay',
      loadout: [],
      behavior: 'idle',
      ...over,
    });

  it('every member is mounted, a group without a mount is not', () => {
    const w = new NpcWorld(fight([horsemen(), group({ id: 'g-foot', side: 'patriot' })]));
    expect(w.membersOf('g-horse').every((a) => a.mounted)).toBe(true);
    expect(w.membersOf('g-foot').every((a) => !a.mounted)).toBe(true);
  });

  it('horsemen stand wider than foot: a line and a file are MOUNT_SPREAD times as open', () => {
    const foot = memberSlots(horsemen({ mount: undefined }));
    const horse = memberSlots(horsemen());
    const gap = (s: Array<{ x: number; z: number }>): number =>
      Math.hypot(s[1]!.x - s[0]!.x, s[1]!.z - s[0]!.z);
    expect(gap(horse) / gap(foot)).toBeCloseTo(MOUNT_SPREAD, 6);
    const fileFoot = memberSlots(horsemen({ mount: undefined, formation: 'patrol' }));
    const fileHorse = memberSlots(horsemen({ formation: 'patrol' }));
    expect(gap(fileHorse) / gap(fileFoot)).toBeCloseTo(MOUNT_SPREAD, 6);
  });

  it('they ride at a mounted pace and keep the wider file behind the lead', () => {
    const m = fight([
      horsemen({
        formation: 'patrol',
        count: 3,
        behavior: 'ride:p-road',
        spawn: { position: { x: 100, y: 0, z: -250 }, headingDeg: 0 },
      }),
    ]);
    const w = new NpcWorld(m);
    const lead = w.membersOf('g-horse')[0]!;
    expect(lead.speed).toBe(PACE_SPEED.canter);
    run(w, 2);
    const [a, b] = w.membersOf('g-horse');
    expect(Math.hypot(a!.st.x - b!.st.x, a!.st.z - b!.st.z)).toBeCloseTo(1.6 * MOUNT_SPREAD, 1);
  });

  it('a mounted group is carried in a checkpoint and keeps its mount', () => {
    const w = new NpcWorld(fight([horsemen()]));
    run(w, 1);
    const save = w.capture();
    const w2 = new NpcWorld(fight([horsemen()]));
    w2.restore(JSON.parse(JSON.stringify(save)));
    expect(w2.membersOf('g-horse').every((a) => a.mounted)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 2. Meters
// ---------------------------------------------------------------------------

function meterMission(): MissionDef {
  const m = sampleMission();
  m.meters = [{ id: 'thirst', label: 'Thirst', rate: 0.01 }];
  m.checkpoints.push({ id: 'cp-m', label: 'Meter' });
  m.choices.push({
    id: 'ch-m',
    prompt: 'Drink?',
    options: ['go', 'stay', 'turn'].map((id) => ({
      id,
      label: `Option ${id}`,
      tone: 'neutral' as const,
      gradeWeight: 0,
      summary: `Took ${id}.`,
      do: [],
    })),
    hesitate: { summary: 'Waited.', gradeWeight: 0, do: [] },
  });
  m.triggers.push(
    {
      id: 'tr-thirsty',
      when: { kind: 'meter', meter: 'thirst', atLeast: 0.5 },
      do: [{ do: 'setFlag', flag: 'thirsty', value: true }],
    },
    {
      id: 'tr-drink',
      when: { kind: 'interact', target: 'spring' },
      do: [{ do: 'meter', meter: 'thirst', set: 0 }],
    },
    {
      id: 'tr-shade',
      when: { kind: 'interact', target: 'shade' },
      do: [{ do: 'meter', meter: 'thirst', rate: -0.05 }],
    },
    {
      id: 'tr-sip',
      when: { kind: 'interact', target: 'sip' },
      do: [{ do: 'meter', meter: 'thirst', add: -0.2 }],
    },
    {
      id: 'tr-card',
      when: { kind: 'interact', target: 'card' },
      do: [{ do: 'startChoice', node: 'ch-m' }],
    },
    {
      id: 'tr-cp',
      when: { kind: 'interact', target: 'save' },
      do: [{ do: 'checkpoint', checkpoint: 'cp-m' }],
    },
  );
  return m;
}

function meterRun(def: MissionDef = meterMission()) {
  const host = new FakeHost({ auto: true });
  const sent: Array<{ id: string; label: string; value: number; at: number }> = [];
  const box: { rt?: MissionRuntime } = {};
  host.ui.setMeter = (id, label, value) =>
    sent.push({ id, label, value, at: box.rt?.elapsedSeconds ?? 0 });
  const checkpoints: CheckpointData[] = [];
  const rt = new MissionRuntime(def, {
    world: host.world,
    ui: host.ui,
    onCheckpoint: (c) => checkpoints.push(c),
  });
  box.rt = rt;
  rt.start({ skipIntro: true });
  return { host, rt, sent, checkpoints };
}
const tick = (rt: MissionRuntime, n: number): void => {
  for (let i = 0; i < n; i++) rt.tick(DT);
};
const poke = (rt: MissionRuntime, target: string): void => {
  rt.push({ type: 'interact', target });
  rt.tick(DT);
};

describe('mission meters: schema and validator', () => {
  it('a mission with meters and the actions and conditions that use them is clean', () => {
    expect(errorsOf(meterMission())).toEqual([]);
  });

  it('rejects duplicate ids, a bad start or rate, unknown ids, empty orders and bad ranges', () => {
    const m = meterMission();
    m.meters!.push({ id: 'thirst', label: 'Again' }, { id: 'heat', label: ' ', start: 2, rate: 5 });
    m.triggers.push(
      { id: 'tr-1', when: { kind: 'meter', meter: 'nope', atLeast: 0.5 }, do: [] },
      { id: 'tr-2', when: { kind: 'meter', meter: 'thirst' }, do: [] },
      { id: 'tr-3', when: { kind: 'meter', meter: 'thirst', atMost: 3 }, do: [] },
      {
        id: 'tr-4',
        when: { kind: 'flag', flag: 'x' },
        do: [
          { do: 'meter', meter: 'nope', set: 0 },
          { do: 'meter', meter: 'thirst' },
          { do: 'meter', meter: 'thirst', set: 2, add: -5, rate: 9 },
        ],
      },
    );
    expect(errorsOf(m)).toEqual([
      'meters[1].id: duplicate meter "thirst"',
      'meters[2].label: empty label',
      'meters[2].start: must be 0 to 1',
      'meters[2].rate: must be a number of -1 to 1 per second',
      'triggers[10].do[0].meter: unknown meter "nope"',
      'triggers[10].do[1]: meter sets nothing (give set, add or rate)',
      'triggers[10].do[2].set: must be 0 to 1',
      'triggers[10].do[2].add: must be -1 to 1',
      'triggers[10].do[2].rate: must be -1 to 1 per second',
      'triggers[7].when: unknown meter "nope"',
      'triggers[8].when: meter needs atLeast or atMost',
      'triggers[9].when: atLeast and atMost must be 0 to 1',
    ]);
  });

  it('a meter label is player-visible prose (linted)', () => {
    const m = meterMission();
    m.meters![0]!.label = 'A bustling thirst';
    expect(errorsOf(m)).toEqual(['meters[0].label: banned phrase "bustling"']);
  });
});

describe('mission meters in the runtime', () => {
  it('rises with the mission clock and a trigger reads it', () => {
    const { rt } = meterRun();
    expect(rt.meterValues()).toEqual({ thirst: 0 });
    tick(rt, 60 * 30);
    expect(rt.meterValues().thirst).toBeCloseTo(0.3, 3);
    expect(rt.state().flags['thirsty']).toBeUndefined();
    tick(rt, 60 * 21);
    expect(rt.state().flags['thirsty']).toBe(true);
    expect(rt.summary().meters).toEqual({ thirst: expect.closeTo(0.51, 2) });
  });

  it('stands still while a choice card is open, a cutscene plays or the mission is held', () => {
    const { rt, host } = meterRun();
    tick(rt, 60 * 10);
    const at = rt.meterValues().thirst;
    poke(rt, 'card');
    expect(rt.openChoice).toBe('ch-m');
    tick(rt, 60 * 120);
    expect(rt.meterValues().thirst).toBeCloseTo(at as number, 2);
    host.choose('go');
    tick(rt, 2);
    tick(rt, 60 * 10);
    expect(rt.meterValues().thirst as number).toBeGreaterThan((at as number) + 0.09);
  });

  it('set, add and rate act at once and clamp to 0 and 1', () => {
    const { rt } = meterRun();
    tick(rt, 60 * 20);
    poke(rt, 'sip');
    expect(rt.meterValues().thirst).toBeCloseTo(0, 1); // 0.2 - 0.2, then a step of 0.01/60
    tick(rt, 60 * 20);
    poke(rt, 'shade'); // rate -0.05: falls and stops at 0
    tick(rt, 60 * 20);
    expect(rt.meterValues().thirst).toBe(0);
    expect(rt.state().meters!['thirst']!.rate).toBe(-0.05);
    tick(rt, 60 * 10);
    expect(rt.meterValues().thirst).toBe(0);
    poke(rt, 'spring');
    expect(rt.meterValues().thirst).toBe(0);
    // Up to 1 and no higher.
    const hot = meterRun({
      ...meterMission(),
      meters: [{ id: 'thirst', label: 'Thirst', start: 0.99, rate: 0.5 }],
    });
    tick(hot.rt, 60 * 5);
    expect(hot.rt.meterValues().thirst).toBe(1);
  });

  it('is saved in a checkpoint and comes back exactly; an old checkpoint resets to the data', () => {
    const { rt, checkpoints } = meterRun();
    tick(rt, 60 * 25);
    poke(rt, 'shade');
    tick(rt, 60 * 2);
    poke(rt, 'save');
    const cp = checkpoints[0]!;
    expect(cp.runtime.meters!['thirst']!.rate).toBe(-0.05);
    const at = rt.meterValues().thirst;
    poke(rt, 'spring');
    expect(rt.meterValues().thirst).toBe(0);
    rt.restore(cp);
    expect(rt.meterValues().thirst).toBe(at);
    expect(rt.state().meters).toEqual(cp.runtime.meters);
    const old = structuredClone(cp);
    delete old.runtime.meters;
    rt.restore(old);
    expect(rt.meterValues()).toEqual({ thirst: 0 });
    expect(rt.state().meters!['thirst']!.rate).toBe(0.01);
  });

  it('a mission with no meters keeps its state shape', () => {
    const { rt } = meterRun(sampleMission());
    expect('meters' in rt.state()).toBe(false);
    expect('meters' in rt.summary()).toBe(false);
  });

  it('tells the HUD at the start, after actions, and at most four times a second', () => {
    const { rt, sent } = meterRun();
    expect(sent).toEqual([{ id: 'thirst', label: 'Thirst', value: 0, at: 0 }]);
    tick(rt, 60 * 10);
    // 0.01 a second: about one report a second, never faster than 4 Hz, each a real change.
    expect(sent.length).toBeGreaterThanOrEqual(9);
    expect(sent.length).toBeLessThanOrEqual(12);
    for (let i = 1; i < sent.length; i++) {
      expect(sent[i]!.at - sent[i - 1]!.at).toBeGreaterThanOrEqual(0.25 - 1e-9);
      expect(Math.abs(sent[i]!.value - sent[i - 1]!.value)).toBeGreaterThanOrEqual(0.01 - 1e-9);
    }
    const n = sent.length;
    poke(rt, 'spring');
    expect(sent.length).toBe(n + 1);
    expect(sent.at(-1)!.value).toBe(0);
  });

  it('a runtime whose UI has no setMeter runs the same', () => {
    const host = new FakeHost({ auto: true });
    const rt = new MissionRuntime(meterMission(), { world: host.world, ui: host.ui });
    rt.start({ skipIntro: true });
    tick(rt, 60 * 51);
    expect(rt.state().flags['thirsty']).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 3. Ring formation and per-group hold fire
// ---------------------------------------------------------------------------

const angleTo = (a: number, b: number): number => {
  const d = Math.atan2(Math.sin(a - b), Math.cos(a - b));
  return Math.abs(d);
};

describe('ring formation', () => {
  const ring = (over: Partial<GroupDef> = {}): GroupDef =>
    group({
      id: 'g-ring',
      side: 'patriot',
      count: 12,
      formation: 'ring',
      spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 0 },
      ...over,
    });

  it('the validator takes it and wants at least three men', () => {
    const m = sampleMission();
    m.groups.push(ring());
    expect(errorsOf(m)).toEqual([]);
    m.groups[1]!.count = 2;
    expect(errorsOf(m)).toEqual(['groups[1].formation: a ring needs at least 3 members']);
    m.groups[1]!.formation = 'circle' as never;
    expect(errorsOf(m)).toEqual(['groups[1].formation: unknown formation "circle"']);
  });

  it('members stand evenly on a circle round the spawn point, each facing outward', () => {
    const slots = memberSlots(ring({ count: 20 }));
    const r = ringRadius(20);
    expect(r).toBeGreaterThan(RING_MIN_RADIUS);
    slots.forEach((s, i) => {
      expect(Math.hypot(s.x, s.z)).toBeCloseTo(r, 6);
      // Facing (heading 0 = north = -z, clockwise) is the bearing from the centre.
      const bearing = Math.atan2(s.x, -s.z);
      expect(angleTo(s.heading!, bearing)).toBeLessThan(1e-9);
      if (i > 0) {
        const prev = slots[i - 1]!;
        expect(Math.hypot(s.x - prev.x, s.z - prev.z)).toBeCloseTo(
          2 * r * Math.sin(Math.PI / 20),
          6,
        );
      }
    });
    // A small ring is never tighter than the minimum radius.
    expect(
      Math.hypot(memberSlots(ring({ count: 4 }))[1]!.x, memberSlots(ring({ count: 4 }))[1]!.z),
    ).toBeCloseTo(RING_MIN_RADIUS, 6);
  });

  it('the circle follows the spawn heading and a mounted ring is wider', () => {
    const turned = memberSlots(
      ring({ spawn: { position: { x: 10, y: 0, z: 5 }, headingDeg: 90 } }),
    );
    const first = turned[0]!;
    // Rank 0 stands straight ahead: east of the centre when the ring faces east.
    expect(first.x).toBeCloseTo(10 + ringRadius(12), 6);
    expect(first.z).toBeCloseTo(5, 6);
    expect(ringRadius(40, MOUNT_SPREAD)).toBeCloseTo(2 * ringRadius(40), 6);
  });

  it('line-hold keeps the ring and the men face outward at their slots', () => {
    const w = new NpcWorld(fight([ring()]));
    const before = w.membersOf('g-ring').map((a) => [a.st.x, a.st.z]);
    run(w, 3);
    w.membersOf('g-ring').forEach((a, i) => {
      expect(a.st.x).toBeCloseTo(before[i]![0]!, 3);
      expect(a.st.z).toBeCloseTo(before[i]![1]!, 3);
      expect(angleTo(a.st.heading, Math.atan2(a.st.x, -a.st.z))).toBeLessThan(0.05);
    });
  });

  it('a live line-hold re-forms the ring round where the group stands', () => {
    const w = new NpcWorld(fight([ring({ behavior: 'idle' })]));
    for (const a of w.membersOf('g-ring')) a.st.x += 30; // the group is somewhere else now
    w.setBehavior('g-ring', 'line-hold');
    run(w, 8);
    const men = w.membersOf('g-ring');
    const cx = men.reduce((s, a) => s + a.st.x, 0) / men.length;
    const cz = men.reduce((s, a) => s + a.st.z, 0) / men.length;
    expect(cx).toBeCloseTo(30, 0);
    for (const a of men) {
      expect(Math.hypot(a.st.x - cx, a.st.z - cz)).toBeCloseTo(ringRadius(12), 0);
      expect(angleTo(a.st.heading, Math.atan2(a.st.x - cx, -(a.st.z - cz)))).toBeLessThan(0.1);
    }
  });

  it('a ring fights every way at once: it marks and fires on foes north and south', () => {
    const w = new NpcWorld(
      fight([
        ring({ count: 10, npc: { fireAt: 60 } }),
        group({
          id: 'g-n',
          side: 'british',
          count: 3,
          behavior: 'idle',
          spawn: { position: { x: 0, y: 0, z: -35 }, headingDeg: 180 },
        }),
        group({
          id: 'g-s',
          side: 'british',
          count: 3,
          behavior: 'idle',
          spawn: { position: { x: 0, y: 0, z: 35 }, headingDeg: 0 },
        }),
      ]),
    );
    w.setAlertness(3);
    const marked = new Set<string>();
    for (let i = 0; i < 60 * 20; i++) {
      w.step(DT, cues());
      for (const a of w.membersOf('g-ring'))
        if (a.st.target) marked.add(a.st.target.split('#')[0]!);
    }
    const shots = w.combat.stats().shots;
    expect(shots).toBeGreaterThan(3);
    expect(marked.has('g-n')).toBe(true);
    expect(marked.has('g-s')).toBe(true);
  });
});

describe('per-group hold fire', () => {
  it('the validator takes actor, group and member targets and rejects the rest', () => {
    const m = sampleMission();
    m.groups.push(group({ id: 'g-a', side: 'british', count: 6 }));
    m.triggers.push({
      id: 'tr-h',
      when: { kind: 'interact', target: 'friend' },
      do: [
        { do: 'holdFire', target: 'g-a' },
        { do: 'holdFire', target: 'friend', on: true },
        { do: 'holdFire', target: 'g-a#2', on: false },
        { do: 'holdFire', target: 'g-a#0-5' },
      ],
    });
    expect(errorsOf(m)).toEqual([]);
    m.triggers[m.triggers.length - 1]!.do.push(
      { do: 'holdFire', target: 'nobody' },
      { do: 'holdFire', target: 'g-a#4-9' },
      { do: 'holdFire', target: 'g-a#3-1' },
      { do: 'holdFire', target: 'g-a', on: 'yes' as never },
    );
    const e = errorsOf(m);
    expect(e).toHaveLength(4);
    expect(e[0]).toContain('unknown actor or group "nobody"');
    expect(e[1]).toContain('"g-a#4-9" is past the 6 members of "g-a"');
    expect(e[2]).toContain('member range "g-a#3-1" runs backwards');
    expect(e[3]).toContain('must be true or false');
  });

  it('parseMemberSelector reads one man and a range', () => {
    expect(parseMemberSelector('g-a#3')).toEqual({ group: 'g-a', from: 3, to: 3 });
    expect(parseMemberSelector('g-a#0-4')).toEqual({ group: 'g-a', from: 0, to: 4 });
    expect(parseMemberSelector('g-a')).toBeNull();
    expect(parseMemberSelector('g-a#x')).toBeNull();
  });

  it('a held group fires nothing at combat alertness while its neighbour fires; release lets it fire', () => {
    const w = twoLines(40);
    // Ducking (E-20) changes who falls, and this seed's militia would break before the release.
    w.combat.duckOn = false;
    w.holdFire('g-pat', true);
    const ev = run(w, 12);
    expect(by(ev, 'g-brit')).toBeGreaterThan(0);
    expect(by(ev, 'g-pat')).toBe(0);
    for (const a of w.membersOf('g-pat')) expect(w.combat.isHeld(a)).toBe(true);
    w.holdFire('g-pat', false);
    const after = run(w, 12);
    expect(by(after, 'g-pat')).toBeGreaterThan(0);
  });

  it('holds only the named men: g#0-2 keeps three silent and the other three fire', () => {
    const w = twoLines(40);
    w.holdFire('g-pat#0-2', true);
    const ev = run(w, 14);
    const shooters = new Set(fired(ev).map((f) => f.npc));
    for (const id of ['g-pat#0', 'g-pat#1', 'g-pat#2']) expect(shooters.has(id)).toBe(false);
    expect([...shooters].filter((s) => s.startsWith('g-pat#')).length).toBeGreaterThan(0);
    // Turning the whole group off clears the parts too.
    w.holdFire('g-pat', true);
    w.holdFire('g-pat', false);
    expect(w.combat.held.size).toBe(0);
  });

  it('an actor can be held by id', () => {
    const m = fight(
      [
        group({
          id: 'g-brit',
          side: 'british',
          count: 4,
          behavior: 'idle',
          loadout: [],
          spawn: { position: { x: -30, y: 0, z: 0 }, headingDeg: 90 },
        }),
      ],
      (d) => {
        const a: ActorDef = {
          id: 'gunner',
          name: 'A gunner',
          character: 'militia-man',
          side: 'patriot',
          spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 270 },
          behavior: 'line-hold',
        };
        d.actors.push(a);
      },
    );
    const w = new NpcWorld(m);
    w.setAlertness(3);
    w.holdFire('gunner', true);
    expect(fired(run(w, 12)).filter((f) => f.npc === 'gunner')).toEqual([]);
    w.holdFire('gunner', false);
    expect(fired(run(w, 12)).filter((f) => f.npc === 'gunner').length).toBeGreaterThan(0);
  });

  it('a man levelling the piece when the hold comes lowers it and fires nothing', () => {
    const w = twoLines(40);
    let found = false;
    for (let i = 0; i < 60 * 20 && !found; i++) {
      w.step(DT, cues());
      found = w.membersOf('g-pat').some((a) => a.st.drill === 'present');
    }
    expect(found).toBe(true);
    w.holdFire('g-pat', true);
    const ev = run(w, 10);
    expect(by(ev, 'g-pat')).toBe(0);
    expect(
      w.membersOf('g-pat').every((a) => a.st.drill !== 'present' && a.st.drill !== 'fire'),
    ).toBe(true);
  });

  it('a volley-by-subdivision line held from firing fires no volley, salute included', () => {
    const w = twoLines(40, { behavior: 'volley-by-subdivision' });
    w.holdFire('g-pat', true);
    w.setAlertness(1); // a salute would fire here
    expect(by(run(w, 8), 'g-pat')).toBe(0);
    w.setAlertness(3);
    expect(by(run(w, 8), 'g-pat')).toBe(0);
    w.holdFire('g-pat', false);
    expect(by(run(w, 12), 'g-pat')).toBeGreaterThan(0);
  });

  it('a hold marches on: held men still advance and walk', () => {
    const w = new NpcWorld(
      fight([group({ id: 'g-pat', side: 'patriot', count: 4, behavior: 'line-advance:m-west' })]),
    );
    w.holdFire('g-pat', true);
    const x0 = w.membersOf('g-pat')[0]!.st.x;
    run(w, 5);
    expect(w.membersOf('g-pat')[0]!.st.x).toBeLessThan(x0 - 3);
  });

  it('is saved in checkpoints; an older checkpoint restores with no hold', () => {
    const w = twoLines(40);
    w.holdFire('g-pat', true);
    w.holdFire('g-brit#1', true);
    run(w, 1);
    const save = JSON.parse(JSON.stringify(w.capture()));
    expect(save.holdFire).toEqual(['g-brit#1', 'g-pat']);
    const w2 = twoLines(40);
    w2.restore(save);
    expect([...w2.combat.held].sort()).toEqual(['g-brit#1', 'g-pat']);
    delete save.holdFire;
    w2.restore(save);
    expect(w2.combat.held.size).toBe(0);
    // And a world with no hold keeps its save shape.
    expect('holdFire' in twoLines(40).capture()).toBe(false);
  });
});

describe('hold fire and hidden actors through the runtime', () => {
  it('the actions reach the world; a world without NPCs only logs a warning', () => {
    const host = new FakeHost({ auto: true });
    const calls: string[] = [];
    Object.assign(host.world, {
      spawnActor: (id: string) => calls.push(`spawn ${id}`),
      despawnActor: (id: string) => calls.push(`despawn ${id}`),
      holdFire: (t: string, on: boolean) => calls.push(`hold ${t} ${String(on)}`),
    });
    const m = withActions(
      { do: 'holdFire', target: 'friend' },
      { do: 'holdFire', target: 'friend', on: false },
      { do: 'spawnActor', actor: 'friend' },
      { do: 'despawnActor', actor: 'friend' },
    );
    const rt = new MissionRuntime(m, { world: host.world, ui: host.ui });
    rt.start({ skipIntro: true });
    rt.push({ type: 'interact', target: 'friend' });
    rt.tick(DT);
    expect(calls).toEqual([
      'hold friend true',
      'hold friend false',
      'spawn friend',
      'despawn friend',
    ]);
    const bare = new FakeHost({ auto: true });
    const rt2 = new MissionRuntime(m, { world: bare.world, ui: bare.ui });
    rt2.start({ skipIntro: true });
    rt2.push({ type: 'interact', target: 'friend' });
    rt2.tick(DT);
    expect(rt2.recentLog().filter((l) => l.kind === 'warn')).toHaveLength(4);
    expect(rt2.phase).toBe('play');
  });
});

// ---------------------------------------------------------------------------
// 4. Hidden actors
// ---------------------------------------------------------------------------

describe('ActorDef.initial and spawnActor', () => {
  const smoke = (over: Partial<ActorDef> = {}): ActorDef => ({
    id: 'old-smoke',
    name: 'Old Smoke',
    character: 'native-man',
    side: 'native',
    camp: 'crown',
    spawn: { position: { x: 100, y: 0, z: -300 }, headingDeg: 90 },
    behavior: 'idle',
    initial: false,
    ...over,
  });
  const hiddenMission = (): MissionDef =>
    fight([], (d) => {
      d.actors.push(smoke());
      d.triggers.push({
        id: 'tr-spring',
        when: { kind: 'interact', target: 'friend' },
        do: [{ do: 'spawnActor', actor: 'old-smoke' }],
      });
    });

  it('the validator takes it, ref-checks the actions, and warns about an actor never brought in', () => {
    const m = sampleMission();
    m.actors.push(smoke());
    expect(errorsOf(m)).toEqual([]);
    expect(warningsOf(m)).toEqual([
      'actors[1].initial: "old-smoke" starts hidden and no spawnActor brings it in',
    ]);
    m.triggers.push({
      id: 'tr-s',
      when: { kind: 'interact', target: 'friend' },
      do: [
        { do: 'spawnActor', actor: 'old-smoke' },
        { do: 'despawnActor', actor: 'old-smoke' },
        { do: 'spawnActor', actor: 'nobody' },
      ],
    });
    expect(errorsOf(m)).toEqual(['triggers[1].do[2]: unknown actor "nobody"']);
    expect(warningsOf(m)).toEqual([]);
    m.actors[1]!.initial = 'no' as never;
    expect(errorsOf(m)).toContain('actors[1].initial: must be true or false');
  });

  it('nothing of a hidden actor is in the world: no agent, no target, no zone fact', () => {
    const w = new NpcWorld(hiddenMission());
    expect(w.agent('old-smoke')).toBeUndefined();
    expect(w.agents).toHaveLength(0);
    expect(w.nearestEnemy('patriot', 100, -300, 50)).toBeNull();
    expect(run(w, 2).filter((e) => e.type === 'zone')).toEqual([]);
    expect(w.capture().spawnedActors).toEqual([]);
  });

  it('spawnActor brings him in (zone entry reported), is a no-op twice, and he is a target', () => {
    const w = new NpcWorld(hiddenMission());
    w.spawnActor('old-smoke');
    w.spawnActor('old-smoke');
    expect(w.agents).toHaveLength(1);
    const a = w.agent('old-smoke')!;
    expect(a.fights).toBe('british');
    const ev = run(w, 1);
    expect(ev).toContainEqual(
      expect.objectContaining({ type: 'zone', zone: 'z-road', who: 'old-smoke', inside: true }),
    );
    expect(w.nearestEnemy('patriot', 100, -300, 50)?.id).toBe('old-smoke');
  });

  it('despawnActor takes him out again with his zone exit and no death', () => {
    const w = new NpcWorld(hiddenMission());
    w.spawnActor('old-smoke');
    run(w, 1);
    w.despawnActor('old-smoke');
    expect(w.agent('old-smoke')).toBeUndefined();
    const ev = run(w, 1);
    expect(ev).toContainEqual(
      expect.objectContaining({ type: 'zone', zone: 'z-road', who: 'old-smoke', inside: false }),
    );
    expect(ev.filter((e) => e.type === 'died')).toEqual([]);
    expect(w.nearestEnemy('patriot', 100, -300, 50)).toBeNull();
  });

  it('is carried in checkpoints; an older checkpoint restores the starting cast', () => {
    const w = new NpcWorld(hiddenMission());
    w.spawnActor('old-smoke');
    run(w, 1);
    const save = JSON.parse(JSON.stringify(w.capture()));
    expect(save.spawnedActors).toEqual(['old-smoke']);
    const w2 = new NpcWorld(hiddenMission());
    w2.restore(save);
    expect(w2.agent('old-smoke')).toBeDefined();
    w2.despawnActor('old-smoke');
    w2.restore(save);
    expect(w2.agent('old-smoke')).toBeDefined();
    delete save.spawnedActors;
    w2.restore(save);
    expect(w2.agent('old-smoke')).toBeUndefined();
    // A mission with no hidden actor keeps its save shape.
    const plain = new NpcWorld(fight([group({ id: 'g-a', side: 'patriot' })]));
    expect('spawnedActors' in plain.capture()).toBe(false);
  });

  it('actors that start in the world are unchanged (initial left out or true)', () => {
    const m = fight([], (d) => {
      d.actors.push(
        smoke({ id: 'a1', initial: undefined, spawn: { position: { x: 0, y: 0, z: 0 } } }),
      );
      d.actors.push(smoke({ id: 'a2', initial: true, spawn: { position: { x: 3, y: 0, z: 0 } } }));
    });
    const w = new NpcWorld(m);
    expect(w.agents.map((a) => a.id)).toEqual(['a1', 'a2']);
  });

  it('through the mission host: a trigger brings him in, and a checkpoint keeps it', async () => {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'e21b'), scheduler: null });
    const hook = createTestHook(e);
    const m = hiddenMission();
    m.checkpoints.push({ id: 'cp-x', label: 'X' });
    const host = new MissionHost(e, m, { skipIntro: true });
    host.start();
    await host.npcReady;
    const view = (id: string) => e.command('npc', 'agent', id) as NpcAgentView | null;
    expect(view('old-smoke')).toBeNull();
    host.push({ type: 'interact', target: 'friend' });
    hook.step(3);
    expect(view('old-smoke')).not.toBeNull();
    e.command('npc', 'holdFire', 'old-smoke', true);
    expect((e.command('npc', 'held') as string[]).includes('old-smoke')).toBe(true);
    expect(view('old-smoke')!.held).toBe(true);
    host.dispose();
  });
});

// ---------------------------------------------------------------------------
// 5. The player's rifle
// ---------------------------------------------------------------------------

describe('the long rifle (M17)', () => {
  const rifle = FIREARMS['long-rifle']!;
  const loadSeconds = (tuning?: Partial<typeof MUSKET_TUNING>): number => {
    const m = new Musket(new Rng('rifle-test'), { rounds: 10, tuning });
    m.setLoaded(false); // cock down: the whole drill, half cock included
    const input: MusketInput = {
      fire: false,
      aim: false,
      reload: true,
      tend: false,
      interrupt: false,
    };
    let t = 0;
    while (!m.loaded && t < 120) {
      m.step(input, DT);
      input.reload = false;
      t += DT;
    }
    return t;
  };

  it('is in the item registry the validator uses, as a rifle with no bayonet', () => {
    expect(rifle).toMatchObject({ id: 'long-rifle', kind: 'rifle', bayonet: false });
    expect(SLICE_ITEMS as readonly string[]).toContain('long-rifle');
    expect(firearmInLoadout(['powder-horn', 'long-rifle'])?.id).toBe('long-rifle');
    expect(rifle.defaultRounds).toBe(24);
  });

  it('loads in about 32 s from empty at Standard (the musket in about 10)', () => {
    const musket = loadSeconds();
    const long = loadSeconds(rifle.tuning);
    expect(musket).toBeGreaterThan(8);
    expect(musket).toBeLessThan(12);
    expect(long).toBeGreaterThan(30);
    expect(long).toBeLessThan(33);
    expect(long / musket).toBeGreaterThan(2.8);
  });

  it('aims with half the cone of the musket, in every stance', () => {
    const a = new Musket(new Rng('c1'), { rounds: 5 });
    const b = new Musket(new Rng('c2'), { rounds: 5, tuning: rifle.tuning });
    for (const m of [a, b]) m.aim = 1;
    expect(b.coneSigma()).toBeCloseTo(a.coneSigma() / 2, 9);
    expect(b.coneSigma() * 1000).toBeCloseTo(3, 6);
    for (const m of [a, b]) m.context.crouched = true;
    expect(b.coneSigma()).toBeCloseTo(a.coneSigma() / 2, 9);
  });

  it('only the loading drill is slower: make ready and the lock remedies are not', () => {
    const b = new Musket(new Rng('c3'), { rounds: 5, tuning: rifle.tuning });
    const a = new Musket(new Rng('c4'), { rounds: 5 });
    expect(b.makeReadyDuration()).toBe(a.makeReadyDuration());
    expect(b.stageDuration('pick-vent')).toBe(a.stageDuration('pick-vent'));
    expect(b.stageDuration('change-flint')).toBe(a.stageDuration('change-flint'));
    expect(b.stageDuration('ram')).toBeCloseTo(a.stageDuration('ram') * 3.17, 6);
  });

  it('applyTuning switches in place and back, keeping the object the balls read', () => {
    const m = new Musket(new Rng('c5'), { rounds: 5 });
    const object = m.tuning;
    m.applyTuning(rifle.tuning);
    expect(m.tuning).toBe(object);
    expect(m.tuning.coneAimedMrad).toBe(3);
    expect(m.tuning.drillScale).toBe(3.17);
    m.applyTuning();
    expect(m.tuning.coneAimedMrad).toBe(MUSKET_TUNING.coneAimedMrad);
    expect(m.tuning.drillScale).toBe(1);
    expect(m.tuning.muzzleSpeed).toBe(MUSKET_TUNING.muzzleSpeed);
  });

  it('through the mission host: a rifle role gets the rifle at start, and a role switch re-tunes it', async () => {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'e21b-rifle'), scheduler: null });
    // The player's piece is the test scene's; build the same pieces here.
    const [{ PhysicsWorld }, { loadRapier }, { CollisionGroups }, { Player }, { PlayerMusket }] =
      await Promise.all([
        import('../../src/physics/world'),
        import('../../src/physics/rapier'),
        import('../../src/physics/groups'),
        import('../../src/gameplay/player/player'),
        import('../../src/gameplay/weapons/player-musket'),
      ]);
    const rapier = await loadRapier();
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 200, hy: 0.5, hz: 200, groups: CollisionGroups.terrain });
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    const musket = new PlayerMusket(e, p, player);
    musket.attach();
    const hook = createTestHook(e);
    const m = sampleMission();
    m.actors = [];
    m.groups = [];
    delete m.role.mount;
    m.role.loadout = ['long-rifle', 'powder-horn'];
    m.segments = [
      {
        id: 'seg-bru',
        role: {
          title: 'A soldier of the Brunswick regiment',
          sex: 'male',
          side: 'hessian',
          outfit: 'civilian-1775',
          loadout: ['brown-bess-long'],
        },
        card: {
          date: { start: '1777-10-07', label: 'October 7, 1777' },
          place: { name: 'Saratoga', region: 'New York' },
        },
        spawn: { position: { x: 20, y: 0, z: 20 } },
      },
    ];
    m.triggers.push({
      id: 'tr-seg',
      when: { kind: 'interact', target: 'friend' },
      do: [{ do: 'switchRole', segment: 'seg-bru' }],
    });
    const host = new MissionHost(e, m, { skipIntro: true });
    host.start();
    hook.step(5);
    const view = (): MusketStateView => e.state().sections.musket as MusketStateView;
    expect(view().item).toBe('long-rifle');
    expect(musket.musket.tuning.coneAimedMrad).toBe(3);
    // A checkpoint carries the make: a restore into a musket scene puts the rifle back.
    const save = JSON.parse(JSON.stringify(musket.capture()));
    musket.setItem('militia-musket');
    expect(musket.musket.tuning.coneAimedMrad).toBe(MUSKET_TUNING.coneAimedMrad);
    musket.restore(save);
    expect(view().item).toBe('long-rifle');
    expect(musket.musket.tuning.coneAimedMrad).toBe(3);
    host.push({ type: 'interact', target: 'friend' });
    hook.step(10);
    hook.step(60 * 6); // the segment card

    expect(view().item).toBe('brown-bess-long');
    expect(musket.musket.tuning.coneAimedMrad).toBe(MUSKET_TUNING.coneAimedMrad);
    expect(musket.setItem('no-such-piece')).toBe(false);
    expect(view().item).toBe('brown-bess-long');
    host.dispose();
  });
});

// ---------------------------------------------------------------------------
// 6. M24 requests
// ---------------------------------------------------------------------------

describe('present-arms (M24)', () => {
  it('is a registry name with no argument', () => {
    expect(BEHAVIORS_V1['present-arms']).toBe('none');
    const m = sampleMission();
    m.groups.push(group({ id: 'g-guard', side: 'patriot', behavior: 'present-arms' }));
    expect(errorsOf(m)).toEqual([]);
    m.groups[1]!.behavior = 'present-arms:z-road';
    expect(errorsOf(m)).toEqual(['groups[1].behavior: behavior "present-arms" takes no argument']);
  });

  it('a line standing at present arms keeps its place and fires at nobody, even at combat alertness', () => {
    const w = twoLines(30, { behavior: 'present-arms' }, { behavior: 'idle', loadout: [] });
    const before = w.membersOf('g-pat').map((a) => [a.st.x, a.st.z]);
    const ev = run(w, 12);
    expect(by(ev, 'g-pat')).toBe(0);
    w.membersOf('g-pat').forEach((a, i) => {
      expect(a.st.x).toBeCloseTo(before[i]![0]!, 3);
      expect(a.mode).toBe('present');
    });
  });

  it('another order ends the salute: line-hold fires again', () => {
    const w = twoLines(30, { behavior: 'present-arms' }, { behavior: 'idle', loadout: [] });
    run(w, 4);
    w.setBehavior('g-pat', 'line-hold');
    expect(by(run(w, 14), 'g-pat')).toBeGreaterThan(0);
  });

  it('a live present-arms re-forms a scattered group into a line where it stands', () => {
    const w = new NpcWorld(
      fight([
        group({ id: 'g-q', side: 'patriot', formation: 'crowd', count: 8, behavior: 'idle' }),
      ]),
    );
    w.setBehavior('g-q', 'present-arms');
    run(w, 6);
    const men = w.membersOf('g-q');
    const zs = men.map((a) => a.st.z);
    const xs = men.map((a) => a.st.x);
    // A line abreast across heading 270 (west): the men differ in z and agree in x.
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(5);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(1);
  });
});

describe('orders to part of a group (M24)', () => {
  const queue = (): NpcWorld =>
    new NpcWorld(
      fight([group({ id: 'g-queue', side: 'civilian', count: 8, behavior: 'idle', loadout: [] })]),
    );

  it('g#0-2 sends three men to the place; the rest stay', () => {
    const w = queue();
    const home = w.membersOf('g-queue').map((a) => [a.st.x, a.st.z]);
    w.setBehavior('g-queue#0-2', 'goto:m-clerk');
    run(w, 90);
    w.membersOf('g-queue').forEach((a, i) => {
      if (i <= 2) {
        expect(Math.hypot(a.st.x - 40, a.st.z - 40)).toBeLessThan(4);
        expect(a.behavior).toBe('goto:m-clerk');
      } else {
        expect(a.st.x).toBeCloseTo(home[i]![0]!, 3);
        expect(a.behavior).toBe('idle');
      }
    });
    // They spread round the place rather than piling on one point.
    const men = w.membersOf('g-queue').slice(0, 3);
    expect(Math.hypot(men[0]!.st.x - men[1]!.st.x, men[0]!.st.z - men[1]!.st.z)).toBeGreaterThan(
      0.3,
    );
  });

  it('a single man (g#5) takes an order alone', () => {
    const w = queue();
    w.setBehavior('g-queue#5', 'goto:m-clerk');
    expect(
      w
        .membersOf('g-queue')
        .map((a) => a.behavior)
        .filter((b) => b !== 'idle'),
    ).toEqual(['goto:m-clerk']);
    expect(w.agent('g-queue#5')!.behavior).toBe('goto:m-clerk');
  });

  it('a later whole-group order replaces the part order', () => {
    const w = queue();
    w.setBehavior('g-queue#0-2', 'goto:m-clerk');
    w.setBehavior('g-queue', 'goto:m-west');
    expect(w.membersOf('g-queue').every((a) => a.behavior === 'goto:m-west')).toBe(true);
    w.setBehavior('g-queue#0', 'idle');
    expect(w.agent('g-queue#0')!.behavior).toBe('idle');
    expect(w.agent('g-queue#1')!.behavior).toBe('goto:m-west');
  });

  it('survives a checkpoint (the world rebuilds from its overrides)', () => {
    const w = queue();
    w.setBehavior('g-queue#0-2', 'goto:m-clerk');
    run(w, 5);
    const save = JSON.parse(JSON.stringify(w.capture()));
    const w2 = queue();
    w2.restore(save);
    expect(w2.agent('g-queue#1')!.behavior).toBe('goto:m-clerk');
    expect(w2.agent('g-queue#6')!.behavior).toBe('idle');
    expect(w2.agent('g-queue#1')!.st.x).toBeCloseTo(w.agent('g-queue#1')!.st.x, 6);
  });

  it('is respawned with its order: a group spawned later takes the part order given before', () => {
    const m = fight([
      group({
        id: 'g-late',
        side: 'civilian',
        count: 6,
        behavior: 'idle',
        loadout: [],
        initial: false,
      }),
    ]);
    const w = new NpcWorld(m);
    w.setBehavior('g-late#1-2', 'goto:m-clerk');
    w.spawnGroup('g-late');
    expect(w.agent('g-late#1')!.behavior).toBe('goto:m-clerk');
    expect(w.agent('g-late#3')!.behavior).toBe('idle');
  });

  it('setBehavior in the validator takes members and checks the range and the behaviour', () => {
    const m = sampleMission();
    m.groups.push(group({ id: 'g-q', side: 'civilian', count: 5, behavior: 'idle', loadout: [] }));
    m.triggers.push({
      id: 'tr-q',
      when: { kind: 'interact', target: 'friend' },
      do: [
        { do: 'setBehavior', target: 'g-q#0-2', behavior: 'goto:m-road' },
        { do: 'setBehavior', target: 'g-q#7', behavior: 'idle' },
        { do: 'setBehavior', target: 'g-x#1', behavior: 'idle' },
      ],
    });
    expect(errorsOf(m)).toEqual([
      'triggers[1].do[1]: "g-q#7" is past the 5 members of "g-q"',
      'triggers[1].do[2]: unknown actor or group "g-x#1"',
    ]);
  });
});

describe('character pools per group (M24)', () => {
  const crowd = (over: Partial<GroupDef> = {}): GroupDef =>
    group({
      id: 'g-queue',
      side: 'civilian',
      count: 40,
      formation: 'crowd',
      behavior: 'idle',
      loadout: [],
      character: 'civilian-woman-working',
      characters: [
        'civilian-woman-working',
        'civilian-artisan',
        'civilian-artisan',
        'civilian-child',
      ],
      ...over,
    });

  it('the validator wants a non-empty list of known ids', () => {
    const m = sampleMission();
    m.groups.push(crowd());
    expect(errorsOf(m)).toEqual([]);
    m.groups[1]!.characters = [];
    expect(errorsOf(m)).toEqual(['groups[1].characters: omit the field instead of an empty list']);
    m.groups[1]!.characters = ['civilian-child', 'civilian-ghost'];
    const r = validateMission(m, {
      characters: [
        'civilian-woman-working',
        'civilian-child',
        'civilian-m-01',
        'regular-officer-mounted',
      ],
    });
    expect(r.errors.map((e) => `${e.path}: ${e.message}`)).toEqual([
      'groups[1].characters[1]: unknown character "civilian-ghost"',
    ]);
  });

  it('each man takes one id from the pool by a seeded draw; the same every run; weights follow repeats', () => {
    const a = new NpcWorld(fight([crowd()]));
    const b = new NpcWorld(fight([crowd()]));
    const ids = a.membersOf('g-queue').map((m) => m.character);
    expect(ids).toEqual(b.membersOf('g-queue').map((m) => m.character));
    expect(new Set(ids)).toEqual(
      new Set(['civilian-woman-working', 'civilian-artisan', 'civilian-child']),
    );
    const n = (id: string) => ids.filter((x) => x === id).length;
    // The artisan is listed twice: the most common look in 40 men (a seeded draw, so exact).
    expect(n('civilian-artisan')).toBeGreaterThan(n('civilian-child'));
  });

  it('a group with no pool is one look, as before', () => {
    const w = new NpcWorld(fight([crowd({ characters: undefined })]));
    expect(new Set(w.membersOf('g-queue').map((m) => m.character))).toEqual(
      new Set(['civilian-woman-working']),
    );
  });
});
