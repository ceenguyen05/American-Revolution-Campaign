/**
 * E-27: the engine needs M18 to M21 raised.
 *   1. The assisted walk, the Thirst meter and the group behaviours the data uses
 *      (`column-march`, `retreat`, `charge-bayonet`, `crowd`, `ride`): already built in E-08c,
 *      E-21b and E-11b, pinned here against the M18 to M21 shapes.
 *   2. A mounted casualty: the rider is thrown, the horse runs, stands or falls.
 *   3. `sex: 'choice'`: the player's body and outfit.
 */
import { describe, expect, it } from 'vitest';
import { NpcWorld, type NpcEvent } from '../../src/gameplay/npc/npc-world';
import { PACE_SPEED } from '../../src/gameplay/npc/npc-tuning';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { resolvePlayerLook } from '../../src/gameplay/mission/player-look';
import { MissionRuntime } from '../../src/missions/runtime';
import type { ActorDef, GroupDef, MissionDef } from '../../src/missions/schema';
import { validateMission } from '../../src/missions/validate';
import { FakeHost } from './fixtures/fake-mission-host';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;

const cues = (over: Partial<PlayerCues> = {}): PlayerCues => ({
  x: 0,
  y: 0,
  z: -500,
  speed: 0,
  crouched: false,
  seat: null,
  active: true,
  ...over,
});

function run(w: NpcWorld, seconds: number): Array<NpcEvent & { t: number }> {
  const out: Array<NpcEvent & { t: number }> = [];
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) for (const e of w.step(DT, cues())) out.push({ ...e, t: i * DT });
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

function world(groups: GroupDef[], actors: ActorDef[] = []): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.id = 'e27-test';
  m.environment = { startHour: 12, weather: 'clear', season: 'spring' };
  m.actors = actors;
  m.groups = groups;
  m.map.paths.push({
    id: 'p-long',
    points: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: -300 },
    ],
  });
  m.map.zones.push({
    id: 'z-yard',
    shape: 'circle',
    center: { x: 60, y: 0, z: 60 },
    radius: 15,
  });
  return m;
}

const rider = (over: Partial<ActorDef> = {}): ActorDef => ({
  id: 'fraser',
  name: 'An officer',
  character: 'regular-officer-mounted',
  side: 'british',
  mount: 'horse-officer',
  spawn: { position: { x: 20, y: 0, z: 20 }, headingDeg: 90 },
  behavior: 'idle',
  ...over,
});

const dist = (a: { x: number; z: number }, x: number, z: number): number =>
  Math.hypot(a.x - x, a.z - z);

// ---------------------------------------------------------------------------
// 1. Behaviours the M18 to M21 data names
// ---------------------------------------------------------------------------

describe('group behaviours named by the M18 to M21 data', () => {
  it('column-march walks the route in file, in the same order, to its end', () => {
    const w = new NpcWorld(
      world([
        group({
          id: 'g-col',
          side: 'patriot',
          count: 4,
          formation: 'column',
          behavior: 'column-march:p-long',
        }),
      ]),
    );
    run(w, 30);
    const men = w.membersOf('g-col');
    const zs = men.map((a) => a.st.z);
    // North is -z: the lead has gone furthest, each man behind the one before.
    expect(zs[0]!).toBeLessThan(zs[1]!);
    expect(zs[1]!).toBeLessThan(zs[3]!);
    expect(zs[0]!).toBeLessThan(-20);
  });

  it('retreat:<path> marches a column the same way and fires on the move', () => {
    const mk = (foeAt: number): NpcWorld => {
      const w = new NpcWorld(
        world([
          group({
            id: 'g-ret',
            side: 'patriot',
            count: 4,
            formation: 'column',
            behavior: 'retreat:p-long',
          }),
          group({
            id: 'g-chase',
            side: 'british',
            count: 4,
            spawn: { position: { x: foeAt, y: 0, z: 0 }, headingDeg: 270 },
            behavior: 'line-hold',
          }),
        ]),
      );
      w.setAlertness(3);
      return w;
    };
    // Far from the enemy they just march.
    const far = mk(400);
    run(far, 20);
    expect(Math.min(...far.membersOf('g-ret').map((a) => a.st.z))).toBeLessThan(-20);
    // Close to him they fire without halting.
    const near = mk(35);
    const events = run(near, 6);
    expect(events.some((e) => e.type === 'fired' && e.npc.startsWith('g-ret'))).toBe(true);
    expect(Math.min(...near.membersOf('g-ret').map((a) => a.st.z))).toBeLessThan(-1.5);
  });

  it('charge-bayonet closes on the place and hits the pace of the charge inside 40 m', () => {
    const w = new NpcWorld(
      world([
        group({
          id: 'g-chg',
          side: 'british',
          count: 6,
          spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 0 },
          behavior: 'charge-bayonet:z-road',
        }),
      ]),
    );
    run(w, 20);
    const men = w.membersOf('g-chg');
    const mean = men.reduce((n, a) => n + dist(a.st, 100, -300), 0) / men.length;
    // Quick step is 1.2 m/s: about 24 m closer than the 316 m it started.
    expect(mean).toBeLessThan(Math.hypot(100, 300) - 15);
  });

  it('crowd:<zone> keeps the men wandering inside the zone', () => {
    const w = new NpcWorld(
      world([
        group({
          id: 'g-crowd',
          side: 'civilian',
          count: 10,
          formation: 'crowd',
          loadout: [],
          character: 'civilian-m-01',
          spawn: { position: { x: 60, y: 0, z: 60 }, headingDeg: 0 },
          behavior: 'crowd:z-yard',
        }),
      ]),
    );
    run(w, 40);
    for (const a of w.membersOf('g-crowd')) expect(dist(a.st, 60, 60)).toBeLessThanOrEqual(16);
  });

  it('ride:<path> takes a mounted actor along the route at a canter', () => {
    const w = new NpcWorld(
      world(
        [],
        [
          rider({
            spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 0 },
            behavior: 'ride:p-long',
          }),
        ],
      ),
    );
    expect(w.agent('fraser')!.speed).toBe(PACE_SPEED.canter);
    run(w, 5);
    expect(w.agent('fraser')!.st.z).toBeLessThan(-20);
  });
});

// ---------------------------------------------------------------------------
// 2. Mounted casualty
// ---------------------------------------------------------------------------

describe('a mounted casualty', () => {
  it('wounded: the rider is on foot, the horse gallops off along its heading and then stands', () => {
    const w = new NpcWorld(world([], [rider()]));
    const a = w.agent('fraser')!;
    expect(a.mounted).toBe(true);
    w.casualty('fraser', 'wounded');
    expect(a.mounted).toBe(false);
    expect(a.st.wounded).toBe(true);
    expect(a.st.horse).toBe('run');
    run(w, 1);
    // Heading 90 degrees is east (+x): the horse is east of the rider and he has not moved.
    expect(a.st.hx!).toBeGreaterThan(a.st.x + 4);
    expect(a.st.x).toBeCloseTo(20, 3);
    run(w, 8);
    expect(a.st.horse).toBe('stand');
    const at = a.st.hx!;
    run(w, 2);
    expect(a.st.hx).toBe(at);
  });

  it('stays: the horse stands where it was; killed: it falls and lies; dead: the rider lies too', () => {
    const w = new NpcWorld(
      world(
        [],
        [
          rider({ id: 'r-stay' }),
          rider({ id: 'r-kill', spawn: { position: { x: 40, y: 0, z: 20 }, headingDeg: 0 } }),
        ],
      ),
    );
    w.casualty('r-stay', 'wounded', 1, 'stays');
    w.casualty('r-kill', 'dead', 1, 'killed');
    run(w, 3);
    const stay = w.agent('r-stay')!;
    const kill = w.agent('r-kill')!;
    expect(stay.st.horse).toBe('stand');
    expect(stay.st.hx).toBe(20);
    expect(kill.st.horse).toBe('dead');
    expect(kill.st.hfall).toBe(1);
    expect(kill.st.dead).toBe(true);
    expect(kill.st.fall).toBe(1);
  });

  it('a scripted casualty sends no `died` event and a man on foot has no horse', () => {
    const w = new NpcWorld(
      world([], [rider({ id: 'foot', mount: undefined, character: 'militia-man' })]),
    );
    const events = [...w.step(DT, cues())];
    w.casualty('foot', 'wounded');
    events.push(...run(w, 1));
    expect(events.some((e) => e.type === 'died')).toBe(false);
    expect(w.agent('foot')!.st.horse).toBeUndefined();
  });

  it('group members: `count` men are thrown, the rest keep their seats', () => {
    const w = new NpcWorld(
      world([
        group({
          id: 'g-horse',
          side: 'british',
          count: 4,
          mount: 'horse-bay',
          loadout: [],
          behavior: 'idle',
        }),
      ]),
    );
    w.casualty('g-horse', 'dead', 2);
    const men = w.membersOf('g-horse');
    expect(men.filter((a) => a.mounted)).toHaveLength(2);
    expect(men.filter((a) => a.st.horse === 'run')).toHaveLength(2);
  });

  it('a rider shot down in the fight is thrown too (a fatal hit)', () => {
    const w = new NpcWorld(world([], [rider({ id: 'r-hit', essential: false })]));
    const a = w.agent('r-hit')!;
    w.hitAgent(a, 'player', true);
    expect(a.mounted).toBe(false);
    expect(a.st.dead).toBe(true);
    expect(a.st.horse).toBe('run');
  });

  it('survives a checkpoint: the horse where it was, the rider still on foot', () => {
    const w = new NpcWorld(world([], [rider()]));
    w.casualty('fraser', 'wounded', 1, 'killed');
    run(w, 2);
    const save = JSON.parse(JSON.stringify(w.capture()));
    const w2 = new NpcWorld(world([], [rider()]));
    expect(w2.agent('fraser')!.mounted).toBe(true);
    w2.restore(save);
    const b = w2.agent('fraser')!;
    expect(b.mounted).toBe(false);
    expect(b.st.horse).toBe('dead');
    expect(b.st.hfall).toBe(1);
    expect(w2.capture()).toEqual(w.capture());
  });

  it('the schema takes `horse` on a casualty and the validator checks it; the runtime passes it on', () => {
    const m = sampleMission();
    m.triggers.push({
      id: 'tr-fall',
      when: { kind: 'interact', target: 'friend' },
      do: [{ do: 'casualty', target: 'friend', state: 'wounded', horse: 'killed' }],
    });
    expect(validateMission(m).errors).toEqual([]);
    const bad = structuredClone(m);
    (bad.triggers.at(-1)!.do[0] as { horse: string }).horse = 'flies';
    expect(validateMission(bad).errors.map((e) => e.message)).toEqual([
      'horse must be runs, stays or killed, not "flies"',
    ]);
    const host = new FakeHost();
    const rt = new MissionRuntime(m, { world: host.world, ui: host.ui });
    rt.start({ skipIntro: true });
    rt.push({ type: 'interact', target: 'friend' });
    rt.tick(DT);
    expect(host.calls).toContain('casualty friend wounded 1 horse killed');
  });
});

// ---------------------------------------------------------------------------
// 3. sex: 'choice'
// ---------------------------------------------------------------------------

describe("the player's body for a `sex: 'choice'` role", () => {
  it('takes the pick, male by default, and keeps a historical figure as written', () => {
    const choice = { sex: 'choice', outfit: 'camp-water-carrier' } as const;
    expect(resolvePlayerLook(choice).sex).toBe('male');
    expect(resolvePlayerLook(choice, 'female')).toMatchObject({ sex: 'female', chosen: true });
    expect(resolvePlayerLook({ sex: 'female', outfit: 'woman-with-army' }, 'male')).toMatchObject({
      sex: 'female',
      chosen: false,
    });
    expect(resolvePlayerLook({ sex: 'male', outfit: 'sailor' }, 'female').sex).toBe('male');
  });

  it('maps one outfit to the cut for each body where art has one, else wears it as is', () => {
    const variants = { 'camp-water-carrier': { female: 'camp-water-carrier-f' } };
    const choice = { sex: 'choice', outfit: 'camp-water-carrier' } as const;
    expect(resolvePlayerLook(choice, 'female', variants).outfit).toBe('camp-water-carrier-f');
    expect(resolvePlayerLook(choice, 'male', variants).outfit).toBe('camp-water-carrier');
    expect(resolvePlayerLook(choice, 'female', {}).outfit).toBe('camp-water-carrier');
    // E-30: the shipped table carries the water-carrier's woman's cut.
    expect(resolvePlayerLook(choice, 'female').outfit).toBe('camp-water-carrier-f');
  });

  it('the first-person arms follow the outfit', () => {
    expect(resolvePlayerLook({ sex: 'choice', outfit: 'militia-minuteman' }, 'female').arms).toBe(
      'militia-minuteman',
    );
    expect(resolvePlayerLook({ sex: 'choice', outfit: 'camp-water-carrier' }).arms).toBe(
      'male-civilian-farmer',
    );
  });
});
