/**
 * E-15 mission feel: dirt where balls strike, the near miss, the flinch of a man beside a
 * casualty, a rout that scatters, cover for skirmishers, and the view's knock when the
 * player is shot at.
 */
import { describe, expect, it } from 'vitest';
import { COVER, NEAR_MISS } from '../../src/gameplay/npc/npc-combat-tuning';
import { DUCK } from '../../src/gameplay/npc/npc-combat-tuning';
import { NpcWorld, type NpcEvent } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { FirstPersonCameraRig, type RigInput } from '../../src/gameplay/player/camera-rig';
import { STRIKE_TUNING, StrikeField, StrikeView } from '../../src/gameplay/weapons/ball-strikes';
import { Scene, type InstancedBufferAttribute } from 'three/webgpu';
import { ProjectileSystem, type RayHit } from '../../src/gameplay/weapons/projectiles';
import type { GroupDef, MissionDef } from '../../src/missions/schema';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;

function cues(over: Partial<PlayerCues> = {}): PlayerCues {
  return { x: 0, y: 0, z: -500, speed: 0, crouched: false, seat: null, active: true, ...over };
}

function run(w: NpcWorld, seconds: number, p: PlayerCues = cues()): NpcEvent[] {
  const out: NpcEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) out.push(...w.step(DT, p));
  return out;
}

function group(over: Partial<GroupDef> & Pick<GroupDef, 'id' | 'side'>): GroupDef {
  return {
    unit: 'Test',
    character: over.side === 'british' ? 'redcoat-line-infantry' : 'militia-man',
    loadout: over.side === 'british' ? ['brown-bess-long'] : ['militia-musket'],
    count: 12,
    formation: 'line',
    spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 270 },
    behavior: 'line-hold',
    ...over,
  };
}

type Sight = NonNullable<ConstructorParameters<typeof NpcWorld>[1]>['sightLine'] & object;

function world(groups: GroupDef[], sightLine?: Sight, spawn: GroupDef[] = groups): NpcWorld {
  const m: MissionDef = sampleMission();
  delete m.role.mount;
  m.id = 'feel-test';
  m.environment = { startHour: 12, weather: 'clear', season: 'spring' };
  m.actors = [];
  m.groups = groups;
  m.map.zones.push({ id: 'z-wood', shape: 'circle', center: { x: -40, y: 0, z: 0 }, radius: 10 });
  const w = new NpcWorld(m, sightLine ? { sightLine } : {});
  for (const g of spawn) w.spawnGroup(g.id);
  return w;
}

const spread = (values: number[]): number => Math.max(...values) - Math.min(...values);

describe('ball strikes', () => {
  const buffers = (f: StrikeField) => ({
    o: new Float32Array(f.capacity * 3),
    s: new Float32Array(f.capacity),
    a: new Float32Array(f.capacity),
  });

  it('throws dirt up from the strike, spreading and fading, then is gone', () => {
    const f = new StrikeField();
    const { o, s, a } = buffers(f);
    expect(f.write(o, s, a)).toBe(0);
    f.spawn({ x: 2, y: 1, z: -3 });
    f.step(0.1);
    expect(f.write(o, s, a)).toBe(STRIKE_TUNING.perStrike);
    const early = { size: s[0]!, alpha: a[0]! };
    for (let i = 0; i < STRIKE_TUNING.perStrike; i++) {
      expect(o[i * 3 + 1]).toBeGreaterThan(1);
      expect(Math.hypot(o[i * 3]! - 2, o[i * 3 + 2]! + 3)).toBeLessThan(1);
    }
    f.step(0.4);
    f.write(o, s, a);
    expect(s[0]).toBeGreaterThan(early.size);
    expect(a[0]).toBeLessThan(early.alpha);
    f.step(STRIKE_TUNING.life);
    expect(f.write(o, s, a)).toBe(0);
  });

  it('keeps a fixed number of strikes and skips the ones far from the eye', () => {
    const f = new StrikeField();
    const { o, s, a } = buffers(f);
    for (let i = 0; i < STRIKE_TUNING.maxStrikes * 3; i++) f.spawn({ x: i, y: 0, z: 0 });
    expect(f.write(o, s, a)).toBe(f.capacity);
    expect(f.write(o, s, a, { x: 0, y: 0, z: 10_000 })).toBe(0);
  });

  it('a ball tells each stretch it flies, cut short where it strikes', () => {
    const lengths: number[] = [];
    let wall: RayHit | null = null;
    const p = new ProjectileSystem(() => wall);
    p.onFlight = (_owner, _origin, _from, _dir, length) => lengths.push(length);
    p.fire({ x: 0, y: 1.5, z: 0 }, { x: 1, y: 0, z: 0 }, 300);
    p.step(DT);
    wall = { distance: 1, handle: 0 };
    expect(p.step(DT)).toHaveLength(1);
    expect(lengths[0]).toBeGreaterThan(3);
    expect(lengths[1]).toBe(1);
  });
});

describe('under fire', () => {
  it('an enemy ball passing the head is a near miss; a friendly one and a far one are not', () => {
    const w = world([
      group({ id: 'foe', side: 'british' }),
      group({
        id: 'friend',
        side: 'patriot',
        spawn: { position: { x: 0, y: 0, z: 60 }, headingDeg: 270 },
      }),
    ]);
    const player = cues({ x: -30, z: 0 });
    run(w, DT, player);
    const by = (group: string) => w.agents.find((a) => a.group === group)!.id;
    const shoot = (owner: string, offset: number): NpcEvent[] => {
      w.combat.projectiles.fire({ x: -5, y: 1.55, z: offset }, { x: -1, y: 0, z: 0 }, 300, owner);
      return run(w, 0.5, player).filter((e) => e.type === 'nearMiss');
    };
    const near = shoot(by('foe'), 1);
    expect(near).toHaveLength(1);
    expect(near[0]).toMatchObject({ type: 'nearMiss', distance: 1 });
    expect(shoot(by('friend'), 1)).toHaveLength(0);
    expect(shoot(by('foe'), NEAR_MISS.radius + 1)).toHaveLength(0);
    expect(w.combat.stats().nearMisses).toBe(1);
  });

  it('a ball into the ground throws an event where it struck', () => {
    const w = world([group({ id: 'foe', side: 'british' })]);
    run(w, DT);
    w.combat.projectiles.fire(
      { x: 20, y: 1.5, z: 0 },
      { x: Math.SQRT1_2, y: -Math.SQRT1_2, z: 0 },
      300,
      w.agents[0]!.id,
    );
    const strike = run(w, 0.3).find((e) => e.type === 'strike');
    expect(strike).toBeDefined();
    if (strike?.type !== 'strike') return;
    expect(strike.x).toBeGreaterThan(20);
    expect(strike.y).toBeLessThan(0.1);
  });

  it('the men beside a casualty flinch; the enemy and the far end of the line do not', () => {
    const w = world([
      group({ id: 'ours', side: 'patriot' }),
      group({
        id: 'theirs',
        side: 'british',
        spawn: { position: { x: 1, y: 0, z: 0 }, headingDeg: 90 },
      }),
    ]);
    run(w, DT);
    const ours = w.agents.filter((a) => a.group === 'ours');
    const hit = ours[0]!;
    w.hitAgent(hit, 'test', true);
    const flinched = (a: (typeof ours)[number]) => (a.st.flinch ?? 0) > 0;
    const gap = (a: (typeof ours)[number]) => Math.hypot(a.st.x - hit.st.x, a.st.z - hit.st.z);
    expect(ours.some((a) => a !== hit && flinched(a))).toBe(true);
    for (const a of ours) if (a !== hit) expect(flinched(a)).toBe(gap(a) <= 3);
    expect(w.agents.filter((a) => a.group === 'theirs').some(flinched)).toBe(false);
  });
});

describe('a rout', () => {
  it('scatters: every man runs away on his own line and at his own pace', () => {
    const w = world([
      group({ id: 'ours', side: 'patriot' }),
      group({
        id: 'theirs',
        side: 'british',
        spawn: { position: { x: -30, y: 0, z: 0 }, headingDeg: 90 },
      }),
    ]);
    w.combat.holdAll = true;
    run(w, 1);
    const ours = w.agents.filter((a) => a.group === 'ours');
    for (const a of ours.slice(0, 8)) w.hitAgent(a, 'test', true);
    const left = ours.slice(8);
    const start = left.map((a) => ({ x: a.st.x, z: a.st.z }));
    run(w, 4);
    const moved = left.map((a, i) => ({ x: a.st.x - start[i]!.x, z: a.st.z - start[i]!.z }));
    // Away from the enemy to the west, every one of them.
    for (const m of moved) expect(m.x).toBeGreaterThan(2);
    expect(spread(moved.map((m) => Math.atan2(m.z, m.x)))).toBeGreaterThan(0.1);
    expect(spread(moved.map((m) => Math.hypot(m.x, m.z)))).toBeGreaterThan(0.5);
  });
});

describe('cover', () => {
  // A low wall runs through the north part of the skirmish ground (z 3 to 10): a kneeling
  // man's chest there is hidden from anyone, his muzzle is not.
  const inStrip = (z: number) => z >= 3 && z <= 10;
  const lowWall: Sight = (_ax, _ay, _az, _bx, by, bz) =>
    inStrip(bz) && by === COVER.chest ? 0 : 1;
  const skirmishers = group({
    id: 'skirmishers',
    side: 'patriot',
    behavior: 'skirmish:z-wood',
    // Not there at the start: a script brings it in, between two of the units' looks.
    initial: false,
    spawn: { position: { x: -40, y: 0, z: 0 }, headingDeg: 90 },
  });
  const enemy = group({
    id: 'foe',
    side: 'british',
    spawn: { position: { x: 30, y: 0, z: 0 }, headingDeg: 270 },
  });

  /** Spawns the skirmishers in a running world, as a mission script does. */
  function spawnLate(sight: Sight, others: GroupDef[]): { w: NpcWorld; ordered: number[] } {
    const w = world([skirmishers, ...others], sight, others);
    w.holdFire('skirmishers', true);
    run(w, 61 * DT);
    w.spawnGroup('skirmishers');
    const men = w.agents.filter((a) => a.group === 'skirmishers');
    expect(men).toHaveLength(12);
    const ordered: number[] = [];
    for (let i = 0; i < COVER.stagger; i++) {
      w.step(DT, cues());
      ordered.push(men.filter((a) => a.st.spot).length);
    }
    return { w, ordered };
  }
  const behindWall = (w: NpcWorld): number =>
    w.agents.filter((a) => a.group === 'skirmishers' && inStrip(a.st.spotZ)).length;

  it('men spawned mid-mission take cover, with an enemy about or none yet seen', () => {
    for (const others of [[enemy], []]) {
      const open = behindWall(spawnLate(() => 1, others).w);
      const walled = behindWall(spawnLate(lowWall, others).w);
      expect(walled).toBeGreaterThanOrEqual(8);
      expect(walled).toBeGreaterThan(open + 3);
    }
  });

  it('spreads the picks of a group over several steps, and everyone has a spot at the end', () => {
    const { ordered } = spawnLate(lowWall, [enemy]);
    expect(ordered[0]).toBeLessThanOrEqual(2);
    expect(ordered.at(-1)).toBe(12);
  });
});

describe('the view under fire', () => {
  const still: RigInput = {
    feetX: 0,
    feetY: 0,
    feetZ: 0,
    heading: 0,
    pitch: 0,
    crouched: false,
    grounded: true,
    speed: 0,
    mantleProgress: null,
    landingSpeed: 0,
  };
  const worst = (rig: FirstPersonCameraRig) => {
    const out = { pitch: 0, roll: 0, drop: 0 };
    const eye = rig.tuning.standEye;
    for (let i = 0; i < 30; i++) {
      const p = rig.update(still, DT);
      out.pitch = Math.max(out.pitch, Math.abs(p.pitch));
      out.roll = Math.abs(p.roll) > Math.abs(out.roll) ? p.roll : out.roll;
      out.drop = Math.max(out.drop, eye - p.y);
    }
    return out;
  };

  it('flinches for a near miss, knocks harder for a hit, and settles again', () => {
    const rig = new FirstPersonCameraRig();
    rig.nearMiss(1);
    const miss = worst(rig);
    rig.reset();
    rig.struck(1);
    const hit = worst(rig);
    expect(miss.pitch).toBeGreaterThan(0);
    expect(hit.pitch).toBeGreaterThan(miss.pitch * 2);
    expect(Math.abs(hit.roll)).toBeGreaterThan(Math.abs(miss.roll));
    expect(hit.drop).toBeGreaterThan(0.02);
    expect(miss.drop).toBeLessThan(0.001);
    for (let i = 0; i < 180; i++) rig.update(still, DT);
    expect(Math.abs(rig.pose.pitch)).toBeLessThan(1e-3);
    expect(Math.abs(rig.pose.roll)).toBeLessThan(1e-3);
  });

  it('leans away from the side it came from, and half as far with head bob off', () => {
    const rig = new FirstPersonCameraRig();
    rig.struck(1);
    const right = worst(rig);
    rig.reset();
    rig.struck(-1);
    expect(Math.sign(worst(rig).roll)).toBe(-Math.sign(right.roll));
    const calm = new FirstPersonCameraRig({ headBob: false });
    calm.struck(1);
    expect(Math.abs(worst(calm).roll)).toBeCloseTo(Math.abs(right.roll) / 2, 3);
  });
});

describe('dirt view while idle (E-20)', () => {
  it('draws once to build its shader, then neither draws nor uploads until a strike', () => {
    const field = new StrikeField();
    const view = new StrikeView(new Scene(), field);
    const attributes = view as unknown as { offsets: InstancedBufferAttribute };
    const uploads = (): number => attributes.offsets.version;
    view.update(DT);
    expect(view.sprite.visible).toBe(true);
    // A frame has drawn it.
    (view.sprite.onAfterRender as () => void)();
    view.update(DT);
    expect(view.sprite.visible).toBe(false);
    const idle = uploads();
    view.update(DT);
    expect(uploads()).toBe(idle);
    field.spawn({ x: 0, y: 0, z: 0 });
    expect(view.update(DT)).toBe(STRIKE_TUNING.perStrike);
    expect(view.sprite.visible).toBe(true);
    expect(view.sprite.count).toBe(STRIKE_TUNING.perStrike);
    expect(uploads()).toBeGreaterThan(idle);
    view.update(STRIKE_TUNING.life);
    expect(view.sprite.visible).toBe(false);
    const after = uploads();
    view.update(DT);
    expect(uploads()).toBe(after);
  });
});

describe('ducking for a ball (E-20)', () => {
  /** Twelve militia in line at the origin; nobody else on the field. */
  function line(): NpcWorld {
    const m = sampleMission();
    delete m.role.mount;
    m.id = 'duck-test';
    m.actors = [];
    m.groups = [group({ id: 'g-mil', side: 'patriot', count: 12 })];
    const w = new NpcWorld(m);
    w.setAlertness(3);
    run(w, 1);
    return w;
  }
  /** A ball flying east past a man at head height, `aside` m to one side of him. */
  const past = (w: NpcWorld, id: string, aside: number, by: 'british' | 'patriot'): void => {
    const st = w.agent(id)!.st;
    const from = { x: st.x - 4, y: st.y + 1.55, z: st.z + aside };
    w.combat.ballBy(by, { x: st.x - 60, y: from.y, z: from.z }, from, { x: 1, y: 0, z: 0 }, 8);
  };
  const down = (w: NpcWorld): string[] =>
    w.agents.filter((a) => (a.st.duck ?? 0) > 0).map((a) => a.id);

  it('puts men the other side shoots past on one knee for a moment, not twice running', () => {
    const w = line();
    for (const a of w.agents) past(w, a.id, 0.5, 'british');
    const ducked = down(w);
    // Militia: most of them, never all by rule.
    expect(ducked.length).toBeGreaterThan(3);
    expect(w.combat.stats().ducked).toBe(ducked.length);
    const id = ducked[0]!;
    const at = { x: w.agent(id)!.st.x, z: w.agent(id)!.st.z };
    run(w, 0.3);
    expect(w.agent(id)!.st.crouch).toBe(true);
    expect(w.agent(id)!.st.x).toBeCloseTo(at.x, 3);
    expect(w.agent(id)!.st.z).toBeCloseTo(at.z, 3);
    run(w, DUCK.seconds + DUCK.jitter);
    expect(down(w)).toEqual([]);
    expect(w.agent(id)!.st.crouch).toBe(false);
    // Still resting: another ball does nothing.
    past(w, id, 0.5, 'british');
    expect(down(w)).toEqual([]);
  });

  it('heeds neither his own side nor a ball wide of him', () => {
    const w = line();
    for (const a of w.agents) past(w, a.id, 0.5, 'patriot');
    expect(down(w)).toEqual([]);
    const lone = w.agents[0]!;
    past(w, lone.id, DUCK.radius + 14, 'british');
    expect(lone.st.ducks ?? 0).toBe(0);
  });

  it('can be switched off', () => {
    const w = line();
    w.combat.duckOn = false;
    for (const a of w.agents) past(w, a.id, 0.5, 'british');
    expect(down(w)).toEqual([]);
  });
});
