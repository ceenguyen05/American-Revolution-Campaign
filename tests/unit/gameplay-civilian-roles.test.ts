import { beforeAll, describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { createTestHook } from '../../src/core/test-hook';
import { Player } from '../../src/gameplay/player/player';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';
import { parseFlags } from '../../src/core/flags';
import { registerMissionCommands } from '../../src/gameplay/mission/commands';
import { MissionHost } from '../../src/gameplay/mission/mission-host';
import { NpcWorld } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { isWalkable, WalkSurfaces } from '../../src/gameplay/player/walk-surfaces';
import { roleIsArmed } from '../../src/gameplay/weapons/musket-tuning';
import { M7 } from '../../src/missions/data/m07-the-distributor';
import { M8 } from '../../src/missions/data/m08-king-street';
import { M9 } from '../../src/missions/data/m09-a-teapot-tonight';
import { M10 } from '../../src/missions/data/m10-midnight-ride';
import { M11 } from '../../src/missions/data/m11-the-green';
import type { MissionDef } from '../../src/missions/schema';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;
const cues = (over: Partial<PlayerCues> = {}): PlayerCues => ({
  x: 500,
  y: 0,
  z: 500,
  speed: 0,
  crouched: false,
  seat: null,
  active: true,
  ...over,
});

describe('unarmed civilian roles (M7 to M9)', () => {
  it('an empty loadout is empty hands, with or without rounds', () => {
    expect(roleIsArmed({ loadout: [] })).toBe(false);
    expect(roleIsArmed({ loadout: [], rounds: 0 })).toBe(false);
    // Unchanged: a loadout of items with no firearm keeps the piece unless rounds is 0.
    expect(roleIsArmed({ loadout: ['hand-lantern'] })).toBe(true);
    expect(roleIsArmed({ loadout: ['hand-lantern'], rounds: 0 })).toBe(false);
    expect(roleIsArmed({ loadout: ['militia-musket'], rounds: 0 })).toBe(true);
  });

  it('every role and segment of M7, M8 and M9 is unarmed; a militiaman keeps his piece', () => {
    for (const def of [M7, M8, M9]) {
      expect(roleIsArmed(def.role), `${def.id} main`).toBe(false);
      for (const s of def.segments ?? [])
        expect(roleIsArmed(s.role), `${def.id} ${s.id}`).toBe(false);
    }
    // M10 carries a prop pistol with no rounds: empty hands as well (HUD and fire key stay hidden).
    expect(roleIsArmed(M10.role)).toBe(false);
    expect(roleIsArmed(M11.role)).toBe(true);
  });

  it('the host tells the world the role is unarmed from the first step', () => {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const calls: unknown[] = [];
    e.addCommand('musket.set', (p) => void calls.push(p));
    const host = new MissionHost(e, M9, { skipIntro: true });
    host.start();
    e.step(5);
    expect(calls.length).toBeGreaterThan(0);
    // The last patch before the segment switch is the main role's.
    expect(calls.every((c) => (c as { armed?: boolean }).armed !== true)).toBe(true);
    host.dispose();
  });
});

describe('a segment role that plays first (M8, M9)', () => {
  const startOf = (def: MissionDef): { segment: string; stage: string } => {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    registerMissionCommands(e);
    e.command('mission.load', def, { skipIntro: true });
    e.step(600);
    const s = e.command('mission.summary') as { segment: string; stage: string } | null;
    e.command('mission.unload');
    return s ?? { segment: '?', stage: '?' };
  };

  it('M9 opens as the messenger and M8 as the woman, before any main-role play', () => {
    expect(startOf(M9).segment).toBe('seg-messenger');
    expect(startOf(M8).segment).toMatch(/^seg-/);
  });
});

describe('civilians that can spot a masked player', () => {
  function watcher(side: 'loyalist' | 'british' | 'patriot'): NpcWorld {
    const m = sampleMission();
    m.role = { ...m.role, side: 'civilian', outfit: 'tea-party-disguise', loadout: [] };
    delete m.role.mount;
    m.environment = { startHour: 19, weather: 'clear', season: 'winter' };
    m.map.zones.push({ id: 'z-customs', shape: 'circle', center: { x: 0, y: 0, z: 0 }, radius: 6 });
    m.actors = [
      {
        id: 'customs-man',
        name: 'A customs watcher',
        character: 'civilian-gentleman',
        side,
        spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 0 },
        behavior: 'guard:z-customs',
        npc: { sight: 16, fovDeg: 40, lantern: true },
      },
    ];
    m.groups = [];
    return new NpcWorld(m);
  }
  const run = (w: NpcWorld, p: PlayerCues): string[] => {
    const out: string[] = [];
    for (let i = 0; i < 600; i++)
      for (const ev of w.step(DT, p)) if (ev.type === 'spotted') out.push(`${ev.by}:${ev.on}`);
    return out;
  };

  it('a loyalist watcher with a lantern spots a civilian walking up in his cone', () => {
    expect(run(watcher('loyalist'), cues({ x: 0, z: -9, speed: 1.6 }))).toContain(
      'customs-man:true',
    );
  });

  it('out of his cone, behind him, he does not', () => {
    expect(run(watcher('loyalist'), cues({ x: 0, z: 12, speed: 1.6 }))).not.toContain(
      'customs-man:true',
    );
  });

  it('a patriot friend never raises the alarm on the same player', () => {
    expect(run(watcher('patriot'), cues({ x: 0, z: -9, speed: 1.6 }))).toEqual([]);
  });
});

describe('walkable deck support', () => {
  it('lifts the floor over a rotated deck box and leaves the terrain elsewhere', () => {
    const w = new WalkSurfaces();
    const off = w.add({ x: 100, z: 0, hx: 20, hz: 4, rotY: Math.PI / 2, top: 2.2 });
    // Turned a quarter, the long side runs along z.
    expect(w.height(100, 15, -1)).toBeCloseTo(2.2, 6);
    expect(w.height(115, 0, -1)).toBe(-1);
    expect(w.height(100, 25, -1)).toBe(-1);
    // Terrain above the deck wins (a bank over a gangway end).
    expect(w.height(100, 0, 3)).toBe(3);
    off();
    expect(w.height(100, 15, -1)).toBe(-1);
    expect(w.count).toBe(0);
  });

  it('the highest top wins where decks overlap, and rails are not floors', () => {
    const w = new WalkSurfaces();
    w.add({ x: 0, z: 0, hx: 10, hz: 3, top: 1 });
    w.add({ x: 0, z: 0, hx: 2, hz: 2, top: 2.5 });
    expect(w.height(0, 0, 0)).toBe(2.5);
    expect(w.height(8, 0, 0)).toBe(1);
    expect(isWalkable({ hx: 10, hz: 3 })).toBe(true);
    expect(isWalkable({ hx: 3, hz: 0.05 })).toBe(false);
    expect(isWalkable({ hx: 10, hz: 3, walk: false })).toBe(false);
    expect(isWalkable({ hx: 0.2, hz: 0.2, walk: true })).toBe(true);
  });

  it('an NPC placed on a deck stands at the deck top, not the water bed', () => {
    const w = new WalkSurfaces();
    w.add({ x: 40, z: 40, hx: 10, hz: 4, top: 1.8 });
    const m = sampleMission();
    m.actors = [
      {
        id: 'mate',
        name: 'The mate',
        character: 'civilian-artisan',
        side: 'patriot',
        spawn: { position: { x: 42, y: 0, z: 40 } },
        behavior: 'idle',
      },
    ];
    m.groups = [];
    const world = new NpcWorld(m, { groundAt: (x, z) => w.height(x, z, -3) });
    world.step(DT, cues());
    expect(world.agent('mate')!.st.y).toBeCloseTo(1.8, 6);
  });
});

describe('group ids as follow targets and zone occupants (M1)', () => {
  function world(): NpcWorld {
    const m = sampleMission();
    delete m.role.mount;
    m.map.zones.push({ id: 'z-far', shape: 'circle', center: { x: 40, y: 0, z: 0 }, radius: 6 });
    m.map.paths.push({
      id: 'p-east',
      points: [
        { x: 0, y: 0, z: 0 },
        { x: 40, y: 0, z: 0 },
      ],
    });
    m.actors = [
      {
        id: 'elder',
        name: 'An elder',
        character: 'civilian-artisan',
        side: 'neutral',
        spawn: { position: { x: -3, y: 0, z: 2 } },
        behavior: 'follow:g-walkers',
      },
    ];
    m.groups = [
      {
        id: 'g-walkers',
        side: 'neutral',
        unit: 'Walkers',
        character: 'civilian-artisan',
        count: 3,
        formation: 'crowd',
        spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 90 },
        behavior: 'column-march:p-east',
      },
    ];
    return new NpcWorld(m);
  }

  it('an actor told to follow a group keeps up with its lead, and both reach the zone', () => {
    const w = world();
    const events: Array<{ zone: string; who: string; inside: boolean }> = [];
    for (let i = 0; i < 60 * 60; i++)
      for (const ev of w.step(DT, cues()))
        if (ev.type === 'zone') events.push({ zone: ev.zone, who: ev.who, inside: ev.inside });
    expect(events).toContainEqual({ zone: 'z-far', who: 'g-walkers', inside: true });
    const lead = w.livingOf('g-walkers')[0]!;
    const elder = w.agent('elder')!;
    expect(Math.hypot(elder.st.x - lead.st.x, elder.st.z - lead.st.z)).toBeLessThan(8);
    expect(elder.st.x).toBeGreaterThan(15);
  });
});

describe('ambient smoke emitters', () => {
  it('spawns at the emitter rate, rises, and keeps to its own puff budget', async () => {
    const { AmbientSmoke } = await import('../../src/level/ambient-smoke');
    const s = new AmbientSmoke(
      [
        { x: 10, z: 5, rate: 1 },
        { x: -20, z: 8, y: 4, rate: 0.5 },
      ],
      () => 2,
      undefined,
      12,
    );
    for (let i = 0; i < 20 * 60; i++) s.step(1 / 60);
    // 20 s: 20 puffs from the fire, 10 from the chimney.
    expect(s.spawned).toBe(30);
    expect(s.puffs).toBeLessThanOrEqual(12);
    const high = Math.max(...s.field.puffs.map((p) => p.y));
    expect(high).toBeGreaterThan(5);
    // The plume is slim and thin next to a muzzle puff (1.5 m growth, 0.85 opacity).
    const p = s.field.puffs[0]!;
    expect(s.field.radius(p)).toBeLessThanOrEqual(2.6);
    expect(s.field.opacity(p)).toBeLessThan(0.4);
  });
});

describe('column-march on a narrow road (M5, 3.7 m)', () => {
  it('twelve men two abreast stay inside the road strip and keep marching to its end', () => {
    const m = sampleMission();
    delete m.role.mount;
    m.map.paths.push({
      id: 'p-road',
      points: [
        { x: 0, y: 0, z: 0 },
        { x: 120, y: 0, z: 0 },
        { x: 160, y: 0, z: 20 },
      ],
    });
    m.actors = [];
    m.groups = [
      {
        id: 'g-col',
        side: 'british',
        unit: 'Column',
        character: 'redcoat-line-infantry',
        count: 12,
        formation: 'column',
        spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 90 },
        behavior: 'column-march:p-road',
      },
    ];
    const w = new NpcWorld(m);
    // Distance from the road polyline (two legs).
    const off = (x: number, z: number): number => {
      const seg = (ax: number, az: number, bx: number, bz: number): number => {
        const dx = bx - ax;
        const dz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
        return Math.hypot(x - (ax + t * dx), z - (az + t * dz));
      };
      return Math.min(seg(0, 0, 120, 0), seg(120, 0, 160, 20));
    };
    let worst = 0;
    for (let i = 0; i < 60 * 90; i++) {
      w.step(DT, cues());
      // From 40 s the rear rank has caught up onto the road (the column forms up behind its start).
      if (i > 60 * 40)
        for (const a of w.livingOf('g-col')) worst = Math.max(worst, off(a.st.x, a.st.z));
    }
    expect(worst).toBeLessThan(1.85);
    const xs = w.livingOf('g-col').map((a) => a.st.x);
    expect(Math.max(...xs)).toBeGreaterThan(100);
  });
});

describe('a civilian role that enemies can target (RoleDef.fights, M6)', () => {
  const worldFor = (edit: (m: MissionDef) => void): NpcWorld => {
    const m = sampleMission();
    delete m.role.mount;
    m.role = { ...m.role, side: 'civilian', loadout: [] };
    m.actors = [];
    m.groups = [];
    edit(m);
    return new NpcWorld(m);
  };

  it('is nobody\'s target by default, and a "british" one for the enemies of the Crown when set', async () => {
    const { enemies, roleFightingSide } = await import('../../src/gameplay/npc/npc-combat-tuning');
    const plain = worldFor(() => undefined);
    expect(plain.playerSide).toBe('civilian');
    expect(enemies('patriot', plain.playerSide)).toBe(false);
    const driver = worldFor((m) => (m.role.fights = 'british'));
    expect(driver.playerSide).toBe('british');
    expect(enemies('patriot', driver.playerSide)).toBe(true);
    // A Native group against the Crown fights as patriot.
    expect(
      enemies(roleFightingSide({ side: 'native', camp: 'against-crown' }), driver.playerSide),
    ).toBe(true);
    // Friends of the Crown leave him be.
    expect(enemies('british', driver.playerSide)).toBe(false);
  });

  it("a role switch to a segment without `fights` goes back to nobody's target", () => {
    const w = worldFor((m) => (m.role.fights = 'british'));
    w.setRole({ side: 'civilian' });
    expect(w.playerSide).toBe('civilian');
  });
});

describe('packhorse string (M6)', () => {
  it('stands nose to tail; the bolter runs to the marker, stands loose, and is led back when caught', async () => {
    const { PackString, BOLT_SPEED } = await import('../../src/level/packhorses');
    const s = new PackString({
      x: 262,
      z: 8,
      heading: (3 * Math.PI) / 2,
      count: 8,
      bolter: { marker: 'm-bolter', index: 3 },
    });
    s.runTo = { x: 190, z: -30 };
    // Facing west, the string trails east, one spacing apart.
    expect(s.horses[0]!.x).toBeCloseTo(262, 6);
    expect(s.horses[7]!.x).toBeCloseTo(262 + 7 * 2.7, 6);
    expect(s.horses.every((h) => h.state === 'string')).toBe(true);
    // Nothing moves until the marker shows; another marker changes nothing.
    expect(s.markerChanged('m-wounded', true)).toBe(false);
    expect(s.step(1)).toBe(false);
    expect(s.markerChanged('m-bolter', true)).toBe(true);
    const slot = { x: s.bolter!.sx, z: s.bolter!.sz };
    const dist = Math.hypot(190 - slot.x, -30 - slot.z);
    let t = 0;
    while (s.bolter!.state === 'bolting' && t < 60) {
      s.step(1 / 60);
      t += 1 / 60;
    }
    expect(s.bolter!.state).toBe('loose');
    expect(t).toBeCloseTo(dist / BOLT_SPEED, 0);
    expect(s.bolter!.x).toBe(190);
    // The seven others never moved.
    expect(
      s.horses.filter((_h, i) => i !== 3).every((h) => h.state === 'string' && h.x === h.sx),
    ).toBe(true);
    // Caught (marker hidden): led back to the slot, then standing in the string again.
    expect(s.markerChanged('m-bolter', false)).toBe(true);
    for (let i = 0; i < 60 * 60 && s.bolter!.state !== 'string'; i++) s.step(1 / 60);
    expect(s.bolter!.state).toBe('string');
    expect([s.bolter!.x, s.bolter!.z]).toEqual([slot.x, slot.z]);
  });
});

describe('M6 ring: line-hold men fire outward at an attack from the woods', () => {
  it('a ring of 16 regulars holds its circle and returns fire at Native skirmishers (against-crown)', () => {
    const m = sampleMission();
    delete m.role.mount;
    m.environment = { startHour: 12, weather: 'clear', season: 'summer' };
    m.role = { ...m.role, side: 'civilian', fights: 'british', loadout: [] };
    m.actors = [];
    m.groups = [
      {
        id: 'g-ring',
        side: 'british',
        unit: 'The ring',
        character: 'highland-soldier',
        loadout: ['militia-musket'],
        count: 16,
        formation: 'ring',
        spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 0 },
        behavior: 'line-hold',
        npc: { troop: 'regular', fireAt: 60 },
      },
      {
        id: 'g-foe',
        side: 'native',
        camp: 'against-crown',
        unit: 'Skirmishers',
        character: 'trade-cloth-man',
        loadout: ['trade-gun'],
        count: 6,
        formation: 'skirmish',
        spawn: { position: { x: 40, y: 0, z: 0 }, headingDeg: 270 },
        behavior: 'idle',
        npc: { troop: 'militia', fireAt: 60 },
      },
    ];
    const w = new NpcWorld(m);
    w.setAlertness(3);
    let shots = 0;
    for (let i = 0; i < 60 * 2; i++) w.step(DT, cues({ x: 0, z: 2 }));
    // Two seconds in, the ring stands on its circle round the anchor (16 men, 1.3 m apart).
    const centre = w.unitOf({ group: 'g-ring' })!;
    for (const a of w.membersOf('g-ring'))
      expect(Math.hypot(a.st.x - centre.st.ax, a.st.z - centre.st.az)).toBeLessThan(5);
    for (let i = 0; i < 60 * 18; i++)
      for (const ev of w.step(DT, cues({ x: 0, z: 2 }))) if (ev.type === 'fired') shots++;
    expect(shots).toBeGreaterThan(0);
    // The civilian player counts as one of the ring's side to the Natives.
    expect(w.playerSide).toBe('british');
  });
});

describe('the trade gun (Native fighters)', () => {
  it('is a firearm: armed for the player and for an NPC group, no bayonet, 18 rounds', async () => {
    const { FIREARMS, firearmInLoadout, roleIsArmed } =
      await import('../../src/gameplay/weapons/musket-tuning');
    const { npcFirearm } = await import('../../src/gameplay/npc/npc-combat-tuning');
    expect(FIREARMS['trade-gun']).toMatchObject({ defaultRounds: 18, bayonet: false });
    expect(firearmInLoadout(['trade-gun', 'powder-horn'])?.id).toBe('trade-gun');
    expect(roleIsArmed({ loadout: ['trade-gun'], rounds: 0 })).toBe(true);
    expect(npcFirearm('trade-cloth-man', ['trade-gun'])?.id).toBe('trade-gun');
  });
});

describe('the M6 thirst meter', () => {
  it('is labelled Thirst at 0.0012 a second, rises only on a running clock, and never fails the mission', async () => {
    const { M6 } = await import('../../src/missions/data/unreleased');
    expect(M6.meters).toEqual([{ id: 'thirst', label: 'Thirst', start: 0, rate: 0.0012 }]);
    expect(JSON.stringify(M6.failConditions)).not.toContain('thirst');
    // The same meter on the sample mission, driven by a host: 500 s of play = 0.6.
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const m = sampleMission();
    m.meters = M6.meters!;
    const seen: Array<{ id: string; label: string; value: number }> = [];
    e.bus.on('mission.meter', (ev) => seen.push(ev));
    const host = new MissionHost(e, m, { skipIntro: true });
    host.start();
    e.step(500 * 60);
    const last = seen[seen.length - 1]!;
    expect(last.label).toBe('Thirst');
    expect(last.value).toBeGreaterThan(0.55);
    expect(last.value).toBeLessThan(0.65);
    host.dispose();
  });
});

describe('wading', () => {
  it('free at the ankle, 0.78 of the pace in a 0.4 m ford, never under 0.55', async () => {
    const { wadeScale, WADE } = await import('../../src/gameplay/player/wading');
    expect(wadeScale(0)).toBe(1);
    expect(wadeScale(WADE.ankle)).toBe(1);
    expect(wadeScale(0.4)).toBeCloseTo(0.78, 6);
    expect(wadeScale(1.2)).toBe(WADE.floor);
  });

  it('wets the feet while in water, drains on dry ground in 30 s, and splashes once a stride', async () => {
    const { WadeState, WADE } = await import('../../src/gameplay/player/wading');
    const s = new WadeState();
    // 10 s through a 0.4 m ford at 1.4 m/s: 14 m, so 10 strides of 1.4 m.
    let strides = 0;
    let entered = 0;
    for (let i = 0; i < 600; i++) {
      const r = s.update(0.4, 1.4, DT);
      if (r.stepped) strides++;
      if (r.changed === true) entered++;
      expect(r.scale).toBeCloseTo(0.78, 6);
    }
    expect(entered).toBe(1);
    expect(strides).toBeGreaterThanOrEqual(9);
    expect(strides).toBeLessThanOrEqual(10);
    expect(s.wet).toBe(1);
    // Out on the bank: full pace at once, the wet drains over WADE.wetSeconds, no more splashes.
    const out = s.update(0, 1.4, DT);
    expect(out.changed).toBe(false);
    expect(out.scale).toBe(1);
    for (let i = 0; i < 60 * 15; i++) s.update(0, 1.4, DT);
    expect(s.wet).toBeGreaterThan(0.45);
    expect(s.wet).toBeLessThan(0.55);
    for (let i = 0; i < 60 * (WADE.wetSeconds + 1); i++) s.update(0, 1.4, DT);
    expect(s.wet).toBe(0);
    expect(s.strides).toBe(strides);
  });
});

describe('wading on the real controller and the level wiring', () => {
  let rapier: Rapier;
  beforeAll(async () => {
    rapier = await loadRapier();
  });

  function rig() {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 300, hy: 0.5, hz: 300, groups: CollisionGroups.terrain });
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    return { e, player, hook: createTestHook(e) };
  }
  const walk = (hook: ReturnType<typeof createTestHook>): void => {
    hook.input([{ steps: 240, move: [0, 1] }]);
    hook.step(240);
  };

  it('a 0.4 m ford takes 0.78 of the walk: the player covers that much less ground', async () => {
    const { attachWading, wadeScale } = await import('../../src/gameplay/player/wading');
    const dry = rig();
    walk(dry.hook);
    const dryDist = -dry.player.controller.state.feet.z;
    const wet = rig();
    const events: string[] = [];
    wet.e.bus.on('player.wade', (ev) => events.push('wade ' + ev.depth));
    wet.e.bus.on('player.wadeStep', () => events.push('step'));
    // Water 0.4 m over the flat ground everywhere.
    attachWading(wet.e, { player: wet.player, waterAt: () => 0.4 });
    walk(wet.hook);
    const wetDist = -wet.player.controller.state.feet.z;
    expect(wetDist / dryDist).toBeGreaterThan(wadeScale(0.4) - 0.05);
    expect(wetDist / dryDist).toBeLessThan(wadeScale(0.4) + 0.05);
    wet.hook.step(1);
    // The feet rest a few cm above zero, so the depth reads a little under 0.4.
    expect(events[0]).toMatch(/^wade 0.3[5-9]/);
    expect(events.filter((x) => x === 'step').length).toBeGreaterThan(1);
  });

  it('a rider or a boat sitter is not wading', async () => {
    const { attachWading } = await import('../../src/gameplay/player/wading');
    const r = rig();
    const w = attachWading(r.e, {
      player: { controller: r.player.controller, seat: {} },
      waterAt: () => 2,
    });
    r.hook.step(10);
    expect(r.player.controller.wadeScale).toBe(1);
    expect(w.state.depth).toBe(0);
    w.off();
  });
});

describe('wet powder in standing water (M4 trench)', () => {
  const idleIn = { fire: false, aim: false, reload: false, tend: false, interrupt: false };

  it('fills while the feet are in water, raises the misfire chance, dries on land, is saved', async () => {
    const { Musket } = await import('../../src/gameplay/weapons/musket');
    const { createRng } = await import('../../src/core/rng');
    const m = new Musket(createRng('damp'), { rounds: 20 });
    m.context.weather = 'rain';
    const dry = m.misfireParts().chance;
    // Knee-deep (0.5 m) for four minutes: soaked.
    m.context.wetDepth = 0.5;
    for (let i = 0; i < 60 * 150; i++) m.step(idleIn, DT);
    expect(m.damp).toBeGreaterThan(0.9);
    const wet = m.misfireParts().chance;
    expect(wet).toBeGreaterThan(dry * 2);
    // A covered lock (powder kept dry under the coat) keeps most of it out.
    m.context.coveredLock = true;
    expect(m.misfireParts().chance).toBeLessThan(wet / 1.5);
    m.context.coveredLock = false;
    // Ankle depth does nothing; a saved piece keeps its damp; dry land dries it slowly.
    const save = m.capture();
    expect(save.damp).toBeGreaterThan(0.9);
    const back = new Musket(createRng('damp2'), { rounds: 20 });
    back.restore(save);
    expect(back.damp).toBeCloseTo(m.damp, 2);
    m.context.wetDepth = 0.05;
    for (let i = 0; i < 60 * 450; i++) m.step(idleIn, DT);
    expect(m.damp).toBeGreaterThan(0.4);
    expect(m.damp).toBeLessThan(0.6);
    // An older save (no damp) is dry.
    const old = { ...save } as { damp?: number };
    delete old.damp;
    back.restore(old as never);
    expect(back.damp).toBe(0);
  });

  it("setWater and powderDry reach the level and the player's piece through the host", () => {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const levels: Array<[number, number]> = [];
    const patches: unknown[] = [];
    e.addCommand('musket.set', (p) => void patches.push(p));
    const m = sampleMission();
    m.triggers.push({
      id: 'tr-flood',
      when: { kind: 'not', of: { kind: 'flag', flag: 'never' } },
      do: [
        { do: 'setWater', level: 0.5, transitionSeconds: 60 },
        { do: 'powderDry', dry: true },
      ],
    });
    const host = new MissionHost(e, m, {
      skipIntro: true,
      observers: { setWater: (l, s) => levels.push([l, s]) },
    });
    host.start();
    e.step(10);
    expect(levels).toEqual([[0.5, 60]]);
    expect(patches).toContainEqual({ coveredLock: true });
    host.dispose();
  });
});

describe('M4 engine needs that already hold', () => {
  it('a fire lock survives the stage change and a lift after it reaches the piece', async () => {
    const { stagedMission } = await import('./fixtures/staged-mission');
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const locks: Array<{ reload: boolean; fire: boolean }> = [];
    e.addCommand(
      'musket.setLock',
      (l) => void locks.push({ ...(l as { reload: boolean; fire: boolean }) }),
    );
    const m = stagedMission();
    m.triggers = [
      {
        id: 'tr-lock',
        when: { kind: 'not', of: { kind: 'flag', flag: 'locked' } },
        do: [
          { do: 'weaponLock', fire: true },
          { do: 'setFlag', flag: 'locked', value: true },
          { do: 'enterStage', stage: 'lexington' },
          { do: 'setFlag', flag: 'staged', value: true },
        ],
      },
      {
        id: 'tr-lift',
        when: { kind: 'flag', flag: 'staged' },
        do: [{ do: 'weaponLock', fire: false }],
      },
    ];
    const host = new MissionHost(e, m, { skipIntro: true });
    host.start();
    e.step(60 * 30);
    // On at the start, never off across the stage load, off only at the lift (the data's word).
    expect(locks[0]!.fire).toBe(true);
    const lift = locks.findIndex((l) => !l.fire);
    expect(lift).toBeGreaterThan(0);
    expect(locks.slice(0, lift).every((l) => l.fire)).toBe(true);
    host.dispose();
  });
});

describe('setWater on the main plane or the local bodies (M4 trench), absolute heights', () => {
  const handle = (level: number) => {
    const h = {
      level,
      setLevel(v: number) {
        h.level = v;
      },
    };
    return h;
  };

  it('moves local bodies when there is no main plane (trench -0.75 to -0.25 over 60 s), a named one alone', async () => {
    const { WaterSet } = await import('../../src/level/water-set');
    const trench = handle(-0.75);
    const run = handle(-1.2);
    const set = new WaterSet();
    set.add(trench, { id: 'trench' });
    set.add(run, { id: 'run' });
    expect(set.set(-0.25, 60)).toBe(2);
    for (let i = 0; i < 30 * 60; i++) set.step(DT);
    expect(trench.level).toBeCloseTo(-0.5, 2);
    expect(run.level).toBeCloseTo(-0.725, 2);
    for (let i = 0; i < 31 * 60; i++) set.step(DT);
    expect(trench.level).toBeCloseTo(-0.25, 6);
    expect(run.level).toBeCloseTo(-0.25, 6);
    // A named body alone; an unknown name moves nothing.
    expect(set.set(0, 0, 'trench')).toBe(1);
    expect(trench.level).toBe(0);
    expect(run.level).toBeCloseTo(-0.25, 6);
    expect(set.set(5, 0, 'nope')).toBe(0);
  });

  it('with a main plane, a plain setWater moves only it; a checkpoint mid-ramp resumes the ramp', async () => {
    const { WaterSet } = await import('../../src/level/water-set');
    const main = handle(0.2);
    const creek = handle(-3);
    const a = new WaterSet();
    a.add(main, { main: true });
    a.add(creek, { id: 'creek' });
    a.set(0.5, 10);
    for (let i = 0; i < 4 * 60; i++) a.step(DT);
    expect(creek.level).toBe(-3);
    const save = JSON.parse(JSON.stringify(a.capture()));
    const main2 = handle(0.2);
    const creek2 = handle(-3);
    const b = new WaterSet();
    b.add(main2, { main: true });
    b.add(creek2, { id: 'creek' });
    b.restore(save);
    expect(main2.level).toBeCloseTo(main.level, 6);
    for (let i = 0; i < 7 * 60; i++) {
      a.step(DT);
      b.step(DT);
    }
    expect(main.level).toBeCloseTo(0.5, 6);
    expect(main2.level).toBeCloseTo(0.5, 3);
    expect(b.moving).toBe(false);
  });

  it('the wading depth follows the rising surface', async () => {
    const { attachWading } = await import('../../src/gameplay/player/wading');
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const trench = handle(-0.75);
    const c = {
      state: { feet: { x: 0, y: -0.75, z: 0 }, speed: 0, grounded: true },
      wadeScale: 1,
      waterDepth: 0,
    };
    attachWading(e, { player: { controller: c, seat: null }, waterAt: () => trench.level });
    e.step(2);
    expect(c.waterDepth).toBe(0);
    expect(c.wadeScale).toBe(1);
    trench.setLevel(-0.25); // 0.5 m over the trench floor
    e.step(2);
    expect(c.waterDepth).toBeCloseTo(0.5, 6);
    expect(c.wadeScale).toBeCloseTo(0.725, 6);
  });
});

describe('checkpoints carry the NPC boats and the packhorse bolter', () => {
  it('a boat mid-route, a boat waiting and a removed boat come back exactly', async () => {
    const { NpcBoatSim } = await import('../../src/gameplay/boat/npc-boats');
    const { boatProfile } = await import('../../src/gameplay/boat/boat-profiles');
    const route = [
      { x: 0, z: 0 },
      { x: 0, z: -300 },
    ];
    const mk = () => new NpcBoatSim({ id: 'b1', route }, boatProfile('durham-m15'), 0.5, 20);
    const a = mk();
    a.go();
    for (let i = 0; i < 60 * 40; i++) a.step(DT);
    expect(a.s).toBeGreaterThan(20);
    const save = JSON.parse(JSON.stringify(a.capture()));
    const b = mk();
    b.restore(save);
    expect(b.s).toBeCloseTo(a.s, 9);
    expect(b.moving).toBe(true);
    for (let i = 0; i < 60 * 10; i++) {
      a.step(DT);
      b.step(DT);
    }
    expect(b.s).toBeCloseTo(a.s, 6);
    expect(b.pose.x).toBeCloseTo(a.pose.x, 6);
  });

  it('the bolter is saved where it stands loose', async () => {
    const { PackString } = await import('../../src/level/packhorses');
    const mk = () =>
      new PackString({ x: 0, z: 0, heading: 0, count: 4, bolter: { marker: 'm-b', index: 2 } });
    const a = mk();
    a.runTo = { x: 40, z: -30 };
    a.markerChanged('m-b', true);
    for (let i = 0; i < 60 * 3; i++) a.step(DT);
    expect(a.bolter!.state).toBe('bolting');
    const b = mk();
    b.runTo = a.runTo;
    b.restore(JSON.parse(JSON.stringify(a.capture())));
    expect(b.bolter).toMatchObject({ state: 'bolting', x: a.bolter!.x, z: a.bolter!.z });
    for (let i = 0; i < 60 * 10; i++) b.step(DT);
    expect(b.bolter!.state).toBe('loose');
  });
});

describe('packhorse colliders', () => {
  it("a box for each horse standing in the string; the bolter's goes while it is away and returns at its slot", async () => {
    const { PackString, PackColliders, HORSE_BOX } = await import('../../src/level/packhorses');
    const s = new PackString({
      x: 0,
      z: 0,
      heading: (3 * Math.PI) / 2,
      count: 5,
      bolter: { marker: 'm-b', index: 1 },
    });
    s.runTo = { x: -30, z: -20 };
    const live = new Set<number>();
    let next = 0;
    const adds: Array<{ x: number; y: number }> = [];
    const c = new PackColliders(s, () => 2, {
      add: (b) => {
        adds.push({ x: b.x, y: b.y });
        live.add(++next);
        return next;
      },
      remove: (h) => void live.delete(h as number),
    });
    expect(c.count).toBe(5);
    expect(live.size).toBe(5);
    expect(adds[0]!.y).toBeCloseTo(2 + HORSE_BOX.hy, 6);
    s.markerChanged('m-b', true);
    c.sync();
    expect(c.count).toBe(4);
    expect(live.size).toBe(4);
    for (let i = 0; i < 60 * 30; i++) s.step(DT);
    c.sync();
    expect(c.count).toBe(4);
    s.markerChanged('m-b', false);
    for (let i = 0; i < 60 * 60 && s.bolter!.state !== 'string'; i++) s.step(DT);
    c.sync();
    expect(c.count).toBe(5);
    expect(adds[adds.length - 1]!.x).toBeCloseTo(s.bolter!.sx, 6);
    c.dispose();
    expect(live.size).toBe(0);
  });
});

describe('first-person arms for the Native outfits', () => {
  it('lenape-plain and haudenosaunee-trade-cloth have their own arms; the -f ids reuse the male set', async () => {
    const { armsForOutfit } = await import('../../src/gameplay/weapons/fp/fp-contract');
    expect(armsForOutfit('lenape-plain')).toBe('lenape-plain');
    expect(armsForOutfit('lenape-plain-f')).toBe('lenape-plain');
    expect(armsForOutfit('haudenosaunee-trade-cloth')).toBe('haudenosaunee-trade-cloth');
    expect(armsForOutfit('haudenosaunee-trade-cloth-f')).toBe('haudenosaunee-trade-cloth');
    expect(armsForOutfit('mystery-f')).toBe('male-civilian-farmer');
  });
});
