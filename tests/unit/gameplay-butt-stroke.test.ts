/**
 * E-19: the butt stroke. The swing clock (wind-up, blow, recovery, cooldown), the reach
 * test, the militia decision, the player's swing on the engine (empty piece, no shot, a
 * reload broken off, refusals, a hit through a melee layer) and NPC blows (militia in
 * contact swing, regulars do not, out-of-rounds militia close in, stagger then down).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { createTestHook } from '../../src/core/test-hook';
import { DEFAULT_KEYBINDS, sanitizeKeybinds } from '../../src/gameplay/player/keybinds';
import { Player } from '../../src/gameplay/player/player';
import { militiaMelee } from '../../src/gameplay/npc/npc-combat-tuning';
import { NpcWorld, type NpcAgent } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { BUTT_TUNING, ButtStroke, buttReach } from '../../src/gameplay/weapons/butt-stroke';
import { buttPose } from '../../src/gameplay/weapons/musket-view';
import {
  PlayerMusket,
  type MeleeHit,
  type MusketStateView,
} from '../../src/gameplay/weapons/player-musket';
import type { MissionEvent } from '../../src/missions/runtime-api';
import type { GroupDef, MissionDef } from '../../src/missions/schema';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;

describe('butt stroke swing clock', () => {
  it('the blow lands at the end of the wind-up (0.3 s), guard at 0.8 s, next swing at 1.4 s', () => {
    const b = new ButtStroke();
    expect(b.start()).toBe(true);
    let strikeStep = -1;
    let recoveredStep = -1;
    let readyStep = -1;
    for (let i = 1; i <= 120; i++) {
      for (const ev of b.step(DT)) {
        if (ev.type === 'strike') strikeStep = i;
        if (ev.type === 'recovered') recoveredStep = i;
      }
      if (readyStep < 0 && b.ready) readyStep = i;
    }
    expect(strikeStep).toBe(18);
    expect(recoveredStep).toBe(48);
    expect(readyStep).toBe(84);
    expect(b.cycle).toBeCloseTo(1.4, 6);
  });

  it('a second press during the swing or the cooldown is refused', () => {
    const b = new ButtStroke();
    b.start();
    for (let i = 0; i < 10; i++) b.step(DT);
    expect(b.start()).toBe(false);
    for (let i = 0; i < 40; i++) b.step(DT);
    expect(b.phase).toBe('idle');
    expect(b.cooldown).toBeGreaterThan(0);
    expect(b.start()).toBe(false);
    expect(b.swings).toBe(1);
  });

  it('progress runs 0..1 through the swing; capture and restore keep it', () => {
    const b = new ButtStroke();
    b.start();
    for (let i = 0; i < 9; i++) b.step(DT);
    expect(b.progress).toBeCloseTo(0.15 / 0.8, 3);
    const save = b.capture();
    const c = new ButtStroke();
    c.restore(save);
    expect(c.phase).toBe('windup');
    expect(c.progress).toBeCloseTo(b.progress, 6);
    const ev = [...Array(9)].flatMap(() => c.step(DT));
    expect(ev.some((e) => e.type === 'strike')).toBe(true);
  });

  it('the view model draws back, drives the butt out at the blow, and returns to guard', () => {
    const at = 0.375;
    expect(buttPose(0, at).k).toBe(0);
    const back = buttPose(at * 0.7, at);
    expect(back.k).toBe(1);
    expect(back.pose.z).toBeCloseTo(-0.1, 3);
    const blow = buttPose(at, at);
    expect(blow.pose.z).toBeCloseTo(-0.5, 3);
    expect(buttPose(0.999, at).k).toBeLessThan(0.01);
  });
});

describe('butt stroke reach', () => {
  it('about 1.5 m from the body surface in front; not behind, not off the height band', () => {
    const r = BUTT_TUNING.reach + 0.28;
    // Heading 0 faces -z.
    expect(buttReach(0, 0, 0, 0, 0, 0, -(r - 0.02))).toBeGreaterThan(0);
    expect(buttReach(0, 0, 0, 0, 0, 0, -(r + 0.05))).toBe(-1);
    expect(buttReach(0, 0, 0, 0, 0, 0, 1.2)).toBe(-1);
    expect(buttReach(0, 0, 0, 0, 1.2, 0, 0)).toBe(-1);
    expect(buttReach(0, 0, 0, Math.PI / 2, 1.2, 0, 0)).toBeCloseTo(1.2, 6);
    expect(buttReach(0, 0, 0, 0, 0, 1.5, -1)).toBe(-1);
    // Bodies touching: lands whatever the angle.
    expect(buttReach(0, 0, 0, 0, 0, 0, 0.4)).toBeCloseTo(0.4, 6);
  });
});

describe('militia decision', () => {
  it('militia in contact strike; out of rounds they close; regulars never', () => {
    expect(militiaMelee('militia', 'reload', 1.5)).toBe('strike');
    expect(militiaMelee('militia', 'ready', 2)).toBe('strike');
    expect(militiaMelee('militia', 'out', 1)).toBe('strike');
    expect(militiaMelee('militia', 'out', 3.5)).toBe('close');
    expect(militiaMelee('militia', 'reload', 3.5)).toBe('none');
    expect(militiaMelee('militia', 'out', 5)).toBe('none');
    for (const d of ['present', 'fire', 'thrust', 'butt', 'stagger'])
      expect(militiaMelee('militia', d, 1)).toBe('none');
    for (const t of ['regular', 'continental', 'rifle', 'unarmed'] as const) {
      expect(militiaMelee(t, 'out', 1)).toBe('none');
      expect(militiaMelee(t, 'reload', 1)).toBe('none');
    }
  });

  it('the melee action is a rebindable keybind (F); old saves gain it', () => {
    expect(DEFAULT_KEYBINDS.melee).toEqual(['KeyF']);
    const old = { ...DEFAULT_KEYBINDS } as Record<string, readonly string[]>;
    delete old.melee;
    expect(sanitizeKeybinds(old).melee).toEqual(['KeyF']);
    expect(sanitizeKeybinds({ melee: ['Mouse1'] }).melee).toEqual(['Mouse1']);
  });
});

let rapier: Rapier;
beforeAll(async () => {
  rapier = await loadRapier();
});

describe('player butt stroke on the engine', () => {
  function setup() {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 200, hy: 0.5, hz: 200, groups: CollisionGroups.terrain });
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    const musket = new PlayerMusket(e, p, player);
    musket.attach();
    const events: MissionEvent[] = [];
    e.bus.on('mission.event', (ev) => events.push(ev));
    const melee: Array<{ phase: string; cancelledReload: boolean }> = [];
    e.bus.on('weapon.melee', (ev) => melee.push(ev));
    return { e, musket, hook: createTestHook(e), events, melee };
  }
  const mv = (e: Engine): MusketStateView => e.state().sections.musket as MusketStateView;

  it('works on an empty piece: never fires, never spends a round, no shot counted', () => {
    const { e, hook, events, musket } = setup();
    hook.step(30);
    hook.musket.set({ loaded: false, rounds: 0 });
    const strikes: string[] = [];
    musket.addMeleeLayer({
      strike: () => {
        strikes.push('x');
        return null;
      },
    });
    hook.command('musket.melee');
    hook.step(1);
    expect(mv(e).melee.phase).toBe('windup');
    hook.step(17);
    expect(strikes).toHaveLength(1);
    hook.step(60);
    const v = mv(e);
    expect(v.melee.swings).toBe(1);
    expect(v.shots).toBe(0);
    expect(v.rounds).toBe(0);
    expect(v.loaded).toBe(false);
    expect(events.some((x) => x.type === 'shotFired' || x.type === 'shotHit')).toBe(false);
  });

  it('breaks off a reload cleanly (progress kept, R resumes) and holds the piece during the swing', () => {
    const { e, hook, melee } = setup();
    hook.step(30);
    hook.musket.set({ loaded: false, rounds: 5, misfireBase: 0 });
    hook.musket.reload();
    hook.step(150); // into the drill: cartridge bitten, primed
    const before = mv(e);
    expect(before.phase).toBe('reload');
    hook.command('musket.melee');
    hook.step(1);
    const mid = mv(e);
    expect(mid.phase).toBe('idle');
    expect(mid.plan).toEqual([]);
    expect(mid.melee.cancelledReload).toBe(true);
    expect(melee[0]).toEqual({ phase: 'swing', cancelledReload: true });
    expect(mid.rounds).toBe(4);
    // A reload or trigger press during the swing does nothing.
    hook.musket.reload();
    hook.musket.fire();
    hook.step(5);
    expect(mv(e).phase).toBe('idle');
    expect(mv(e).shots).toBe(0);
    // After the swing, R resumes from where the drill stood (no new cartridge).
    hook.step(60);
    hook.musket.reload();
    hook.step(Math.round(12 / DT));
    expect(mv(e).loaded).toBe(true);
    expect(mv(e).rounds).toBe(4);
  });

  it('refuses a press while busy or while the piece is going off; a lock drops it (S-41)', () => {
    const { e, hook } = setup();
    hook.step(30);
    hook.command('musket.melee');
    hook.step(5);
    hook.command('musket.melee');
    hook.step(1);
    expect(mv(e).melee.lastBlocked).toBe('busy');
    expect(mv(e).melee.swings).toBe(1);
    hook.musket.set({ meleeReady: true, misfireBase: 0 });
    hook.musket.aim(true);
    hook.step(70);
    hook.musket.fire();
    hook.step(1); // lock time running
    expect(mv(e).phase).toBe('lock');
    hook.command('musket.melee');
    hook.step(1);
    expect(mv(e).melee.lastBlocked).toBe('firing');
    hook.musket.aim(null);
    hook.step(30);
    e.controls.set('mission', { fire: true });
    hook.command('musket.melee');
    hook.step(1);
    expect(mv(e).melee.phase).toBe('idle');
    expect(mv(e).melee.swings).toBe(1);
    e.controls.set('mission', null);
  });

  it('a blow that meets a body is counted and reported', () => {
    const { e, hook, musket } = setup();
    const hits: MeleeHit[] = [];
    e.bus.on('weapon.meleeHit', (h) => hits.push(h));
    musket.addMeleeLayer({
      strike: (_x, _y, _z, _h, reach) => ({
        target: 'g-foe',
        npc: 'g-foe#0',
        outcome: 'stagger',
        distance: reach.reach,
      }),
    });
    hook.step(30);
    hook.input([{ steps: 2, hold: ['melee'] }]);
    hook.step(30);
    expect(hits).toHaveLength(1);
    expect(mv(e).melee.hits).toBe(1);
    expect(mv(e).melee.lastHit).toMatchObject({ npc: 'g-foe#0', outcome: 'stagger' });
    // Checkpoint keeps the counts and the cooldown.
    const save = musket.capture();
    expect(save.butt?.hits).toBe(1);
  });
});

// --- NPC blows -------------------------------------------------------------------

function cues(over: Partial<PlayerCues> = {}): PlayerCues {
  return { x: 0, y: 0, z: -500, speed: 0, crouched: false, seat: null, active: true, ...over };
}

function run(w: NpcWorld, seconds: number, p: PlayerCues = cues()): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) w.step(DT, p);
}

function one(id: string, side: 'british' | 'patriot', x: number, over: Partial<GroupDef> = {}) {
  return {
    id,
    side,
    unit: 'Test',
    character: side === 'british' ? 'redcoat-line-infantry' : 'militia-man',
    loadout: side === 'british' ? ['brown-bess-long'] : ['militia-musket'],
    count: 1,
    formation: 'line',
    spawn: { position: { x, y: 0, z: 0 }, headingDeg: side === 'british' ? 270 : 90 },
    behavior: 'line-hold',
    ...over,
  } as GroupDef;
}

function world(groups: GroupDef[]): NpcWorld {
  const m: MissionDef = sampleMission();
  delete m.role.mount;
  m.id = 'butt-test';
  m.environment = { startHour: 12, weather: 'clear', season: 'spring' };
  m.actors = [];
  m.groups = groups;
  return new NpcWorld(m);
}

const agent = (w: NpcWorld, id: string): NpcAgent => w.agents.find((a) => a.id === id)!;

describe('NPC butt stroke', () => {
  /** Puts both men face to face `d` m apart at x = 0 and x = d, with dry pieces. */
  function contact(defender: GroupDef['npc'] | undefined, d: number, alert = 3) {
    const w = world([
      one('g-def', 'patriot', 0, defender ? { npc: defender } : {}),
      one('g-foe', 'british', d, { loadout: [], npc: { troop: 'unarmed' } }),
    ]);
    w.setAlertness(alert);
    const def = agent(w, 'g-def#0');
    w.combat.muskets.get(def.id)?.setLoaded(false);
    return { w, def, foe: agent(w, 'g-foe#0') };
  }

  it('a militiaman with an enemy in contact swings the butt; the blow lands at the wind-up', () => {
    const { w, def } = contact(undefined, 1.5);
    let swungAt = -1;
    for (let i = 0; i < 60 && swungAt < 0; i++) {
      w.step(DT, cues());
      if (def.st.drill === 'butt') swungAt = i;
    }
    // Checked every 6 steps (0.1 s).
    expect(swungAt).toBeGreaterThanOrEqual(0);
    expect(swungAt).toBeLessThan(6);
    expect(w.combat.buttSwings).toBe(1);
    // Wind-up 0.4 s + recovery 0.5 s, then back to his piece with the cooldown running.
    run(w, 0.95);
    expect(def.st.drill).not.toBe('butt');
    expect(def.st.melee).toBeGreaterThan(0);
  });

  it('regulars and continentals never swing; no blow below combat alertness', () => {
    for (const troop of ['regular', 'continental'] as const) {
      const { w, def } = contact({ troop }, 1.5);
      let butt = false;
      for (let i = 0; i < 300; i++) {
        w.step(DT, cues());
        if (def.st.drill === 'butt') butt = true;
      }
      expect(butt, troop).toBe(false);
      expect(w.combat.buttSwings).toBe(0);
    }
    const { w } = contact(undefined, 1.5, 2);
    run(w, 3);
    expect(w.combat.buttSwings).toBe(0);
  });

  it('a militiaman out of rounds steps in on an enemy 3.5 m off and swings', () => {
    const { w, def } = contact(undefined, 3.5);
    const m = w.combat.muskets.get(def.id)!;
    m.setRounds(0);
    run(w, 0.5);
    expect(def.st.drill === 'out' || def.st.drill === 'butt').toBe(true);
    run(w, 3);
    expect(def.st.x).toBeGreaterThan(1);
    expect(w.combat.buttSwings).toBeGreaterThan(0);
  });

  it('the blows land about half the time; a reeling man struck again goes down', () => {
    const { w, foe } = contact(undefined, 1.5);
    run(w, 30);
    expect(w.combat.buttSwings).toBeGreaterThan(5);
    expect(foe.st.down || foe.st.dead || w.combat.buttHits > 0).toBe(true);
    const w2 = world([one('g-foe', 'british', 1, { loadout: [], npc: { troop: 'unarmed' } })]);
    const b = agent(w2, 'g-foe#0');
    b.st.drill = 'stagger';
    b.st.drillT = 0.5;
    const out = w2.combat.buttBlow(b, 'test', 0, 0);
    expect(['down', 'dead']).toContain(out);
  });

  it('the player strikes the nearest enemy in front; friends and men behind are never struck', () => {
    const w = world([
      one('g-foe', 'british', 0, { loadout: [], spawn: { position: { x: 0, y: 0, z: -1.2 } } }),
      one('g-friend', 'patriot', 0, { spawn: { position: { x: 0.3, y: 0, z: -0.9 } } }),
      one('g-back', 'british', 0, { loadout: [], spawn: { position: { x: 0, y: 0, z: 1.2 } } }),
    ]);
    w.step(DT, cues());
    const foe = agent(w, 'g-foe#0');
    const hit = w.combat.strikeByPlayer(foe.st.x, 0, foe.st.z + 1.2, 0)!;
    expect(hit.npc).toBe('g-foe#0');
    expect(hit.target).toBe('g-foe');
    expect(['stagger', 'down', 'dead']).toContain(hit.outcome);
    if (hit.outcome === 'stagger') {
      expect(foe.st.drill).toBe('stagger');
      // Knocked back away from the blow.
      expect(foe.st.z).toBeLessThan(-1.5);
    }
    // Facing south only the man behind is in the blow.
    const back = w.combat.strikeByPlayer(0, 0, 0, Math.PI);
    expect(back?.npc).toBe('g-back#0');
    expect(agent(w, 'g-friend#0').st.drill).not.toBe('stagger');
    expect(w.combat.buttHits).toBe(2);
  });

  it('a reeling man stands still and goes back to his drill after the stagger', () => {
    const w = world([one('g-foe', 'british', 0, { behavior: 'line-advance:none' })]);
    const b = agent(w, 'g-foe#0');
    b.st.drill = 'stagger';
    b.st.drillT = BUTT_TUNING.stagger;
    const x0 = b.st.x;
    run(w, 0.5);
    expect(b.st.x).toBeCloseTo(x0, 6);
    expect(b.st.drill).toBe('stagger');
    run(w, 0.6);
    expect(b.st.drill).not.toBe('stagger');
  });
});
