/**
 * E-11b: NPC combat. Volley timing, fire-open ranges and weapons-free alertness, morale,
 * the bayonet charge, wounds and the mission events they send, smoke, the player's
 * exposure, and checkpoints that restore a fight exactly.
 */
import { describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { Rng } from '../../src/core/rng';
import { createTestHook } from '../../src/core/test-hook';
import { MissionHost } from '../../src/gameplay/mission/mission-host';
import { capsuleHit } from '../../src/gameplay/npc/npc-combat';
import {
  MORALE,
  TROOP,
  enemies,
  reloadScaleFor,
  troopOf,
} from '../../src/gameplay/npc/npc-combat-tuning';
import {
  freshMorale,
  moraleLoss,
  moraleOfficer,
  moraleOrder,
  moraleShock,
  stepMorale,
} from '../../src/gameplay/npc/morale';
import { benchBattle } from '../../src/gameplay/npc/npc-system';
import { slotOffset, zoneSpot } from '../../src/gameplay/npc/npc-tactics';
import { NpcWorld, type NpcEvent } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { Musket } from '../../src/gameplay/weapons/musket';
import { SmokeField } from '../../src/gameplay/weapons/smoke';
import { M10, M11, M12 } from '../../src/missions/data';
import type { GroupDef, MissionDef } from '../../src/missions/schema';
import { validateMission } from '../../src/missions/validate';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;

function cues(over: Partial<PlayerCues> = {}): PlayerCues {
  return { x: 0, y: 0, z: -500, speed: 0, crouched: false, seat: null, active: true, ...over };
}

function run(
  w: NpcWorld,
  seconds: number,
  p: PlayerCues | ((t: number) => PlayerCues) = cues(),
): Array<NpcEvent & { t: number }> {
  const out: Array<NpcEvent & { t: number }> = [];
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    const c = typeof p === 'function' ? p(i * DT) : p;
    for (const e of w.step(DT, c)) out.push({ ...e, t: i * DT });
  }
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

/** Day mission, open ground, no actors; `groups` as given. */
function fight(groups: GroupDef[], edit: (m: MissionDef) => void = () => undefined): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.id = 'combat-test';
  m.environment = { startHour: 12, weather: 'clear', season: 'spring' };
  m.actors = [];
  m.groups = groups;
  m.map.markers.push({ id: 'm-west', label: 'West', at: { x: -60, y: 0, z: 0 } });
  m.map.zones.push({ id: 'z-wood', shape: 'circle', center: { x: -40, y: 0, z: 0 }, radius: 10 });
  edit(m);
  return m;
}

/** Every musket fires (timing tests). */
function noMisfires(w: NpcWorld): void {
  for (const m of w.combat.muskets.values())
    m.tuning.misfireBase = { story: 0, standard: 0, veteran: 0 };
}

type Fired = Extract<NpcEvent, { type: 'fired' }> & { t: number };
const fired = (ev: Array<NpcEvent & { t: number }>): Fired[] =>
  ev.filter((e): e is Fired => e.type === 'fired');

describe('combat tuning', () => {
  it('reload scale makes the musket drill take the troop cycle (rows 2 and 4)', () => {
    for (const troop of ['regular', 'militia'] as const) {
      const t = TROOP[troop];
      const s = reloadScaleFor(t);
      const m = new Musket(new Rng('cycle'), {
        rounds: 10,
        tuning: {
          reloadScale: { story: s, standard: s, veteran: s },
          misfireBase: { story: 0, standard: 0, veteran: 0 },
        },
      });
      let time = 0;
      // As after a shot: cock down, nothing in the barrel.
      m.setLoaded(false);
      m.step({ fire: false, aim: false, reload: true, tend: false, interrupt: false }, DT);
      while (m.phase === 'reload' && time < 60) {
        m.step({ fire: false, aim: false, reload: false, tend: false, interrupt: false }, DT);
        time += DT;
      }
      // Load + make ready + 1.3 s aim = the cycle.
      const total = time + m.makeReadyDuration() + 1.3;
      expect(total).toBeGreaterThan(t.cycle - 0.6);
      expect(total).toBeLessThan(t.cycle + 0.6);
    }
  });

  it('troop classes and sides', () => {
    expect(troopOf('british', 'redcoat-light-infantry', true, undefined)).toBe('regular');
    expect(troopOf('patriot', 'militia-man', true, undefined)).toBe('militia');
    expect(troopOf('patriot', 'militia-man', false, undefined)).toBe('unarmed');
    expect(troopOf('patriot', 'militia-man', true, 'continental')).toBe('continental');
    expect(enemies('british', 'patriot')).toBe(true);
    expect(enemies('patriot', 'hessian')).toBe(true);
    expect(enemies('british', 'civilian')).toBe(false);
    expect(enemies('native', 'british')).toBe(false);
  });

  it('formation slots and zone spots', () => {
    expect(slotOffset('line', 0, 3)).toEqual({ r: -0.8, f: 0 });
    expect(slotOffset('line', 1, 20).f).toBeLessThan(0);
    expect(slotOffset('column', 3, 10)).toEqual({ r: 0.45, f: -1.2 });
    const z = { id: 'z', shape: 'circle' as const, center: { x: 5, y: 0, z: 5 }, radius: 3 };
    for (let k = 0; k < 10; k++) {
      const p = zoneSpot(z, 42, k);
      expect(Math.hypot(p.x - 5, p.z - 5)).toBeLessThanOrEqual(3);
    }
  });

  it('a ray meets a vertical body capsule', () => {
    const o = { x: 0, y: 1.2, z: 0 };
    expect(capsuleHit(o, { x: 1, y: 0, z: 0 }, 50, 20, 0, 0, 1.75)).toBeCloseTo(19.72, 2);
    expect(capsuleHit(o, { x: 1, y: 0, z: 0 }, 10, 20, 0, 0, 1.75)).toBeNull();
    expect(capsuleHit(o, { x: 1, y: 0, z: 0 }, 50, 20, 0.5, 0, 1.75)).toBeNull();
    expect(capsuleHit({ x: 0, y: 2.5, z: 0 }, { x: 1, y: 0, z: 0 }, 50, 20, 0, 0, 1.75)).toBeNull();
  });

  it('validator checks troop, fireAt and breakAt', () => {
    const m = fight([
      group({ id: 'g-a', side: 'british', npc: { troop: 'regular', fireAt: 30, breakAt: 0.5 } }),
    ]);
    const npcErrors = () => validateMission(m).errors.filter((e) => e.path.includes('.npc'));
    expect(npcErrors()).toEqual([]);
    m.groups[0]!.npc = { troop: 'grenadier' as never, fireAt: 2, breakAt: 1.5 };
    const msgs = npcErrors().map((e) => e.path);
    expect(msgs).toEqual(
      expect.arrayContaining([
        'groups[0].npc.troop',
        'groups[0].npc.fireAt',
        'groups[0].npc.breakAt',
      ]),
    );
  });
});

describe('morale state machine', () => {
  it('militia break at 20 percent losses, regulars at 37.5 (row 39)', () => {
    const m = freshMorale();
    for (let i = 0; i < 3; i++) moraleLoss(m, 20, TROOP.militia.breakAt);
    stepMorale(m, DT, true);
    expect(m.morale).toBe('wavering');
    moraleLoss(m, 20, TROOP.militia.breakAt);
    stepMorale(m, DT, true);
    expect(m.morale).toBe('broken');
    const r = freshMorale();
    for (let i = 0; i < 7; i++) moraleLoss(r, 20, TROOP.regular.breakAt);
    stepMorale(r, DT, true);
    expect(r.morale).toBe('wavering');
    moraleLoss(r, 20, TROOP.regular.breakAt);
    stepMorale(r, DT, true);
    expect(r.morale).toBe('broken');
  });

  it('stress falls after a quiet spell; a broken unit rallies only clear of the enemy', () => {
    const m = freshMorale();
    moraleShock(m, 1.2);
    stepMorale(m, DT, true);
    expect(m.morale).toBe('broken');
    // 40 s with the enemy near: stress falls but they stay broken.
    for (let i = 0; i < 40 * 60; i++) stepMorale(m, DT, true);
    expect(m.stress).toBeLessThan(MORALE.rally);
    expect(m.morale).toBe('broken');
    stepMorale(m, DT, false);
    expect(m.morale).toBe('wavering');
    for (let i = 0; i < 60 * 60; i++) stepMorale(m, DT, false);
    expect(m.morale).toBe('steady');
  });

  it('hysteresis, an officer falling, and an order steadying a broken unit', () => {
    const m = freshMorale();
    moraleShock(m, MORALE.waver);
    stepMorale(m, DT, true);
    expect(m.morale).toBe('wavering');
    m.stress = MORALE.waver - MORALE.hysteresis / 2;
    stepMorale(m, DT, true);
    expect(m.morale).toBe('wavering');
    const o = freshMorale();
    moraleOfficer(o, 0.2);
    expect(o.stress).toBeCloseTo(0.5);
    moraleShock(o, 1);
    stepMorale(o, DT, true);
    expect(o.morale).toBe('broken');
    moraleOrder(o);
    expect(o.stress).toBe(MORALE.orderReset);
    expect(o.morale).toBe('steady');
  });
});

describe('fire-open ranges and weapons free', () => {
  /** A line of 6 against a lone enemy standing `d` m west. */
  function range(side: 'british' | 'patriot', d: number, alert: number, npc?: GroupDef['npc']) {
    const foe = side === 'british' ? 'patriot' : 'british';
    const w = new NpcWorld(
      fight([
        group({ id: 'g-line', side, count: 6, ...(npc ? { npc } : {}) }),
        group({
          id: 'g-foe',
          side: foe,
          count: 1,
          behavior: 'idle',
          loadout: [],
          spawn: { position: { x: -d, y: 0, z: 0 } },
        }),
      ]),
    );
    w.setAlertness(alert);
    return fired(run(w, 6)).length;
  }

  it('regulars open at 75 m (row 30), militia at 55 (row 31)', () => {
    expect(range('british', 80, 3)).toBe(0);
    expect(range('british', 70, 3)).toBeGreaterThan(0);
    expect(range('patriot', 60, 3)).toBe(0);
    expect(range('patriot', 50, 3)).toBeGreaterThan(0);
  });

  it('`fireAt` holds fire to the given range; never past the musket limit (row 33)', () => {
    expect(range('patriot', 40, 3, { fireAt: 30 })).toBe(0);
    expect(range('patriot', 25, 3, { fireAt: 30 })).toBeGreaterThan(0);
    expect(range('british', 190, 3, { fireAt: 300 })).toBe(0);
  });

  it('no live fire below alertness 3', () => {
    expect(range('british', 40, 2)).toBe(0);
    expect(range('british', 40, 0)).toBe(0);
  });

  it('a hostile player in range is a mark; a friendly one is not', () => {
    const w = new NpcWorld(fight([group({ id: 'g-line', side: 'british', count: 4 })]));
    w.setAlertness(3);
    expect(fired(run(w, 6, cues({ x: -40, z: 0 }))).length).toBeGreaterThan(0);
    const f = new NpcWorld(fight([group({ id: 'g-line', side: 'patriot', count: 4 })]));
    f.setAlertness(3);
    expect(fired(run(f, 6, cues({ x: -40, z: 0 }))).length).toBe(0);
  });
});

describe('volley by sub-division', () => {
  function volleyWorld(alert: number): NpcWorld {
    const w = new NpcWorld(
      fight([
        group({ id: 'g-guard', side: 'british', count: 12, behavior: 'volley-by-subdivision' }),
        group({
          id: 'g-col',
          side: 'patriot',
          count: 12,
          behavior: 'idle',
          loadout: [],
          formation: 'column',
          spawn: { position: { x: -50, y: 0, z: 0 }, headingDeg: 90 },
        }),
      ]),
    );
    w.setAlertness(alert);
    noMisfires(w);
    return w;
  }

  it('rolls: three sub-divisions of four, 1.5 s apart, each firing together; round two a cycle later', () => {
    const w = volleyWorld(3);
    const shots = fired(run(w, 40)).filter((e) => e.by === 'g-guard');
    const first = shots.slice(0, 12);
    expect(first.every((e) => e.volley && !e.salute)).toBe(true);
    const times = [...new Set(first.map((e) => e.t.toFixed(3)))].map(Number);
    expect(times).toHaveLength(3);
    expect(times[1]! - times[0]!).toBeCloseTo(1.5, 1);
    expect(times[2]! - times[1]!).toBeCloseTo(1.5, 1);
    // Each sub-division's men fire on one step.
    for (const t of times)
      expect(first.filter((e) => e.t.toFixed(3) === t.toFixed(3))).toHaveLength(4);
    // Sub-division 1 fires again about one cycle (15 s) after its first volley.
    const sub1 = shots.filter((e) =>
      ['g-guard#0', 'g-guard#1', 'g-guard#2', 'g-guard#3'].includes(e.npc),
    );
    expect(sub1.length).toBeGreaterThanOrEqual(8);
    const gap = sub1[4]!.t - sub1[0]!.t;
    expect(gap).toBeGreaterThan(TROOP.regular.cycle - 2);
    expect(gap).toBeLessThan(TROOP.regular.cycle + 3);
  });

  it('below combat alertness a volley order is one salute, fired high, no balls', () => {
    const w = volleyWorld(1);
    const shots = fired(run(w, 30));
    expect(shots).toHaveLength(12);
    expect(shots.every((e) => e.salute)).toBe(true);
    expect(w.combat.projectiles.stats.fired).toBe(0);
    expect(w.units.get('g-guard')!.st.salute).toBe(2);
  });
});

describe('wounds, losses and group strength', () => {
  it('hits kill one in four or put the man down; strength and memberDied follow', () => {
    const w = new NpcWorld(
      fight([group({ id: 'g-a', side: 'patriot', count: 40, behavior: 'idle' })]),
    );
    for (const a of [...w.agents]) w.hitAgent(a, 'test');
    const ev = run(w, DT);
    const died = ev.filter((e) => e.type === 'died').length;
    const downed = ev.filter((e) => e.type === 'downed').length;
    expect(died + downed).toBe(40);
    expect(died).toBeGreaterThan(3);
    expect(died).toBeLessThan(18);
    const strength = ev.filter((e) => e.type === 'strength');
    expect(strength.at(-1)).toMatchObject({ group: 'g-a', fraction: 0 });
    expect(w.units.get('g-a')!.st.morale).toBe('broken');
  });

  it('an essential actor is only wounded; scripted deaths send no `died` but cut strength', () => {
    const w = new NpcWorld(
      fight([group({ id: 'g-a', side: 'patriot', count: 4, behavior: 'idle' })], (m) => {
        m.actors.push({
          id: 'captain',
          name: 'A captain',
          character: 'militia-man',
          side: 'patriot',
          spawn: { position: { x: 3, y: 0, z: 3 } },
          behavior: 'idle',
          essential: true,
        });
      }),
    );
    for (let i = 0; i < 5; i++) w.hitAgent(w.agent('captain')!, 'test');
    expect(w.agent('captain')!.st.dead).toBe(false);
    expect(w.agent('captain')!.st.wounded).toBe(true);
    w.casualty('g-a', 'dead', 2);
    const ev = w.drainEvents();
    expect(ev.some((e) => e.type === 'died')).toBe(false);
    expect(ev).toContainEqual({ type: 'strength', group: 'g-a', fraction: 0.5 });
  });

  it('through the mission host: a countsAsLoss death in play adds to losses; group strength reaches groupDefeated', async () => {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const hook = createTestHook(e);
    const m = fight([group({ id: 'g-a', side: 'patriot', count: 4, behavior: 'idle' })], (d) => {
      d.actors.push({
        id: 'mate',
        name: 'A file-mate',
        character: 'militia-man',
        side: 'patriot',
        spawn: { position: { x: 3, y: 0, z: 3 } },
        behavior: 'idle',
        countsAsLoss: true,
      });
      d.triggers.push({
        id: 'tr-half',
        when: { kind: 'groupDefeated', group: 'g-a', fraction: 0.5 },
        do: [{ do: 'setFlag', flag: 'half', value: true }],
      });
    });
    const host = new MissionHost(e, m, { skipIntro: true });
    host.start();
    await host.npcReady;
    e.command('npc', 'hit', 'mate', 'fatal');
    e.command('npc', 'casualty', 'g-a', 'dead', 2);
    hook.step(3);
    const s = host.runtime.state();
    expect(s.stats.losses).toBe(1);
    expect(s.facts.deadActors).toContain('mate');
    expect(s.flags.half).toBe(true);
    host.dispose();
  });

  it('the player: balls cost health by range, health comes back, death at 0 (Story: knocked down)', () => {
    const w = new NpcWorld(fight([group({ id: 'g-line', side: 'british', count: 12 })]));
    w.setAlertness(3);
    const ev = run(w, 60, cues({ x: -20, z: 0 }));
    const hits = ev.filter((e) => e.type === 'playerHit');
    expect(hits.length).toBeGreaterThan(0);
    expect(ev.some((e) => e.type === 'playerDied')).toBe(true);
    expect(w.combat.player.dead).toBe(true);
    const s = new NpcWorld(fight([group({ id: 'g-line', side: 'british', count: 12 })]));
    s.setAlertness(3);
    s.combat.difficulty = 'story';
    const sev = run(s, 60, cues({ x: -20, z: 0 }));
    expect(sev.some((e) => e.type === 'playerDied')).toBe(false);
    expect(sev.some((e) => e.type === 'playerDown')).toBe(true);
  });
});

describe('the bayonet charge and morale', () => {
  function charge(defender: GroupDef['npc']) {
    return new NpcWorld(
      fight([
        group({
          id: 'g-charge',
          side: 'british',
          count: 12,
          behavior: 'charge-bayonet:m-west',
          spawn: { position: { x: 30, y: 0, z: 0 }, headingDeg: 270 },
        }),
        group({
          id: 'g-def',
          side: 'patriot',
          count: 12,
          behavior: 'line-hold',
          spawn: { position: { x: -55, y: 0, z: 0 }, headingDeg: 90 },
          ...(defender ? { npc: defender } : {}),
        }),
      ]),
    );
  }

  it('militia break when a charge comes on inside 50 m (row 38); regulars stand and are shaken', () => {
    const w = charge(undefined);
    const ev = run(w, 40);
    const breaks = ev.filter(
      (e) => e.type === 'morale' && e.group === 'g-def' && e.morale === 'broken',
    );
    expect(breaks).toHaveLength(1);
    // The charge quickened inside 40 m and the broken men ran from it.
    expect(w.units.get('g-charge')!.st.phase).not.toBe('advance');
    const def = w.agents.filter((a) => a.group === 'g-def');
    expect(def.every((a) => a.st.x < -60)).toBe(true);
    const r = charge({ troop: 'continental' });
    const rev = run(r, 40);
    expect(
      rev.some((e) => e.type === 'morale' && e.group === 'g-def' && e.morale === 'broken'),
    ).toBe(false);
    expect(r.units.get('g-def')!.st.shocked).toContain('g-charge');
  });

  it('a wavering unit breaks under the charge it would have stood (regulars at 0.7 stress)', () => {
    const w = charge({ troop: 'regular' });
    // Shaken just before the charge comes inside 50 m.
    const charging = w.units.get('g-charge')!.st;
    run(w, DT);
    while (charging.ax > -12) run(w, 0.25);
    const def = w.units.get('g-def')!.st;
    def.stress = 0.7;
    def.quiet = 0;
    const ev = run(w, 10);
    expect(
      ev.some((e) => e.type === 'morale' && e.group === 'g-def' && e.morale === 'broken'),
    ).toBe(true);
  });
});

describe('smoke', () => {
  it('a volley puffs into the shared smoke field, one puff per few metres of line', () => {
    const smoke = new SmokeField(new Rng('smoke'));
    const w = new NpcWorld(
      fight([
        group({ id: 'g-guard', side: 'british', count: 12, behavior: 'volley-by-subdivision' }),
        group({
          id: 'g-foe',
          side: 'patriot',
          count: 1,
          behavior: 'idle',
          loadout: [],
          spawn: { position: { x: -50, y: 0, z: 0 } },
        }),
      ]),
      { smoke },
    );
    w.setAlertness(3);
    run(w, 6);
    expect(smoke.spawned).toBeGreaterThan(0);
    expect(smoke.spawned).toBeLessThanOrEqual(6);
  });

  it('sight lines through a smoke bank stop the men choosing marks', () => {
    const smoke = new SmokeField(new Rng('bank'), { maxPuffs: 64 });
    smoke.windX = 0;
    smoke.windZ = 0;
    for (let z = -12; z <= 12; z += 2)
      for (const y of [0.8, 1.6]) smoke.spawn('muzzle', { x: -25, y, z }, null);
    smoke.step(4);
    const sight = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) =>
      smoke.lineVisibility({ x: ax, y: ay, z: az }, { x: bx, y: by, z: bz });
    const w = new NpcWorld(
      fight([
        group({ id: 'g-line', side: 'british', count: 6 }),
        group({
          id: 'g-foe',
          side: 'patriot',
          count: 1,
          behavior: 'idle',
          loadout: [],
          spawn: { position: { x: -50, y: 0, z: 0 } },
        }),
      ]),
      { sightLine: sight },
    );
    w.setAlertness(3);
    expect(fired(run(w, 3)).length).toBe(0);
  });
});

describe('player exposure (M11 section 12, M12 section 7.5)', () => {
  /** 36 light infantry skirmishing at 58 m from the player and 20 militia beside him. */
  function green(seed: number, edit: (m: MissionDef) => void = () => undefined): NpcWorld {
    const w = new NpcWorld(
      fight(
        [
          group({
            id: 'g-light',
            side: 'british',
            character: 'redcoat-light-infantry',
            loadout: ['brown-bess-short'],
            count: 36,
            formation: 'line',
            behavior: 'skirmish',
            spawn: { position: { x: 58, y: 0, z: 0 }, headingDeg: 270 },
          }),
          group({
            id: 'g-militia',
            side: 'patriot',
            count: 20,
            behavior: 'flee:m-west',
            spawn: { position: { x: 0, y: 0, z: 4 }, headingDeg: 90 },
          }),
        ],
        (m) => {
          m.id = `exposure-${seed}`;
          edit(m);
        },
      ),
    );
    w.setAlertness(3);
    return w;
  }

  it('walking off within 8 s: a fair chance of a hit, little of dying; standing 20 s in the open is often fatal', () => {
    const N = 40;
    let hit8 = 0;
    let dead8 = 0;
    let dead20 = 0;
    for (let i = 0; i < N; i++) {
      const w = green(i);
      // Walks west (away) at 2 m/s for 8 s.
      const ev = run(w, 8, (t) => cues({ x: -2 * t, z: 0, speed: 2 }));
      if (ev.some((e) => e.type === 'playerHit')) hit8++;
      if (w.combat.player.dead) dead8++;
      const s = green(i + 1000);
      run(s, 20, cues({ x: 0, z: 0 }));
      if (s.combat.player.dead) dead20++;
    }
    // Acceptance numbers are Q-00's to playtest; these bounds catch a broken model.
    // Measured (E-11c, N = 200, movingMark x3): hit within 8 s 14.5 %, dead within 8 s 0.5 %,
    // dead standing 20 s 54 % (M11 section 12: 10 to 15 %, under 3 %, more likely than not).
    expect(hit8 / N).toBeGreaterThan(0.05);
    expect(hit8 / N).toBeLessThan(0.4);
    expect(dead8 / N).toBeLessThan(0.08);
    expect(dead20 / N).toBeGreaterThan(0.25);
  }, 120_000);
});

describe('checkpoints', () => {
  it('a fight restores exactly: muskets mid-drill, balls in flight, morale, wounds, the player', () => {
    const def = fight([
      group({ id: 'g-guard', side: 'british', count: 16, behavior: 'volley-by-subdivision' }),
      group({
        id: 'g-mil',
        side: 'patriot',
        count: 16,
        behavior: 'line-hold',
        spawn: { position: { x: -45, y: 0, z: 0 }, headingDeg: 90 },
      }),
    ]);
    const p = cues({ x: -40, z: 6, speed: 0 });
    const a = new NpcWorld(def);
    a.setAlertness(3);
    let save = null as ReturnType<NpcWorld['capture']> | null;
    for (let i = 0; i < 600; i++) {
      a.step(DT, p);
      if (i === 333) save = structuredClone(a.capture());
    }
    // Something must be happening at the save: balls or a man mid-drill.
    expect(
      save!.combat!.balls.balls.length + Object.keys(save!.combat!.muskets).length,
    ).toBeGreaterThan(0);
    const after = (w: NpcWorld) => {
      const out: string[] = [];
      for (let i = 0; i < 600 - 334; i++)
        for (const e of w.step(DT, p)) out.push(JSON.stringify(e));
      return { events: out, save: JSON.stringify(w.capture()) };
    };
    const b = new NpcWorld(def);
    b.restore(structuredClone(save!));
    const ref = new NpcWorld(def);
    ref.restore(structuredClone(save!));
    const x = after(b);
    const y = after(ref);
    expect(x.events).toEqual(y.events);
    expect(x.save).toBe(y.save);
    // And the restored run matches the original from the save on.
    const c = new NpcWorld(def);
    c.setAlertness(3);
    const orig: string[] = [];
    for (let i = 0; i < 600; i++) {
      const ev = c.step(DT, p);
      if (i > 333) for (const e of ev) orig.push(JSON.stringify(e));
    }
    expect(x.events).toEqual(orig);
    expect(x.save).toBe(JSON.stringify(c.capture()));
  });
});

describe('the slice missions', () => {
  it('M10, M11 and M12 name no behaviour the engine lacks', () => {
    for (const def of [M10, M11, M12]) {
      const names: string[] = [];
      const w = new NpcWorld(def, { onUnsupported: (n) => names.push(n) });
      for (const g of def.groups) w.spawnGroup(g.id);
      for (const st of def.stages ?? []) w.enterStage(st.id);
      run(w, 1);
      expect(names).toEqual([]);
    }
  });

  it('bench: 80 men firing for 10 s', () => {
    const r = benchBattle(80, 10);
    expect(r.npcs).toBe(80);
    expect(r.shots).toBeGreaterThan(50);
    expect(r.usPerStep).toBeGreaterThan(0);
  });
});
