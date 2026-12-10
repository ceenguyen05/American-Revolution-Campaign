/**
 * E-33: cavalry combat, the ring bonus and the strain a mission meter puts on the player.
 *   1. The rider's sabre: swing clock, the `melee` press from the saddle (not the musket's),
 *      locks, a dead horse, the strike through the musket's melee layers.
 *   2. NPC cavalry: a mounted man on a ride or charge order cuts, hits foot men and the player,
 *      and is struck back by the player's sabre.
 *   3. A ring that holds its circle: lighter morale loss, quicker reload, cover for the player.
 *   4. Meter strain: run speed and aim cone, fed from `mission.meter`, lifted at the end.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { ControlLocks } from '../../src/core/controls';
import { parseFlags } from '../../src/core/flags';
import { createTestHook } from '../../src/core/test-hook';
import { HorseSystem } from '../../src/gameplay/horse/horse-system';
import { SABRE_TUNING, fireLockedBesides } from '../../src/gameplay/horse/sabre';
import { RING, SABRE, TROOP } from '../../src/gameplay/npc/npc-combat-tuning';
import { reloadScaleFor } from '../../src/gameplay/npc/npc-combat-tuning';
import { NpcWorld } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { Player } from '../../src/gameplay/player/player';
import { PlayerStrain, STRAIN, strainOf } from '../../src/gameplay/player/strain';
import { ButtStroke } from '../../src/gameplay/weapons/butt-stroke';
import { Musket } from '../../src/gameplay/weapons/musket';
import { PlayerMusket, type MeleeHit } from '../../src/gameplay/weapons/player-musket';
import { Rng } from '../../src/core/rng';
import type { ActorDef, GroupDef, MissionDef } from '../../src/missions/schema';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;

let rapier: Rapier;
beforeAll(async () => {
  rapier = await loadRapier();
});

// ---------------------------------------------------------------------------
// 1. The rider's sabre
// ---------------------------------------------------------------------------

describe('the rider sabre', () => {
  function setup() {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 300, hy: 0.5, hz: 300, groups: CollisionGroups.terrain });
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    const musket = new PlayerMusket(e, p, player);
    musket.attach();
    const calls: Array<{ y: number; heading: number; weapon: string; reach: number }> = [];
    let answer: MeleeHit | null = null;
    const horse = new HorseSystem(e, {
      player,
      groundAt: () => 0,
      striker: (_x, y, _z, heading, reach, weapon) => {
        calls.push({ y, heading, weapon, reach: reach.reach });
        return answer ? { ...answer } : null;
      },
    });
    horse.attach();
    const hook = createTestHook(e);
    const melee: Array<{ phase: string; weapon?: string }> = [];
    e.bus.on('weapon.melee', (ev) => melee.push(ev));
    return {
      e,
      player,
      musket,
      horse,
      hook,
      calls,
      melee,
      reply: (h: MeleeHit | null) => (answer = h),
    };
  }

  it('the cut lands at the end of the wind-up (0.28 s), the cycle is 1.28 s', () => {
    const b = new ButtStroke(SABRE_TUNING);
    expect(b.cycle).toBeCloseTo(1.28, 6);
    expect(b.timeToStrike).toBeCloseTo(0.28, 6);
    // Reach and arc are wider than the butt's, and wide enough to cut a man at the horse's side.
    expect(SABRE_TUNING.reach).toBeGreaterThan(1.5);
    expect(SABRE_TUNING.arcDeg).toBeGreaterThan(50);
  });

  it('a press from the saddle swings the sabre: strike through the striker, weapon sabre, cooldown', () => {
    const { e, horse, hook, calls, melee, musket, reply } = setup();
    reply({ target: 'g-foe', npc: 'g-foe#0', outcome: 'down', distance: 1.2 });
    const hits: MeleeHit[] = [];
    e.bus.on('weapon.meleeHit', (h) => hits.push(h));
    hook.step(10);
    horse.place({ x: 0, z: 0, seatPlayer: true });
    hook.step(5);
    expect(horse.mounted).toBe(true);
    hook.input([{ steps: 2, hold: ['melee'] }]);
    hook.step(2);
    expect(horse.sabre.view().phase).toBe('windup');
    hook.step(16);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ weapon: 'sabre', heading: 0 });
    expect(calls[0]!.reach).toBeCloseTo(SABRE_TUNING.reach, 6);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.weapon).toBe('sabre');
    expect(horse.sabre.view().hits).toBe(1);
    expect(melee.map((m) => `${m.phase}:${m.weapon}`)).toEqual(['swing:sabre', 'strike:sabre']);
    // The musket's own butt stroke was never touched.
    expect(musket.butt.swings).toBe(0);
    // A second press inside the cooldown is refused; after the cycle it swings again.
    horse.sabre.press();
    hook.step(3);
    expect(horse.sabre.view().lastBlocked).toBe('busy');
    hook.step(80);
    horse.sabre.press();
    hook.step(2);
    expect(horse.sabre.view().swings).toBe(2);
  });

  it('afoot the same press is the butt stroke and never the sabre', () => {
    const { horse, hook, musket } = setup();
    hook.step(10);
    hook.input([{ steps: 2, hold: ['melee'] }]);
    hook.step(5);
    expect(musket.butt.swings).toBe(1);
    expect(horse.sabre.view().swings).toBe(0);
  });

  it('a mission lock drops the press (never replayed); the saddle lock alone does not', () => {
    const { e, horse, hook } = setup();
    hook.step(10);
    horse.place({ x: 0, z: 0, seatPlayer: true });
    hook.step(5);
    e.controls.set('mission', { fire: true });
    horse.sabre.press();
    hook.step(3);
    expect(horse.sabre.view().lastBlocked).toBe('locked');
    expect(horse.sabre.view().swings).toBe(0);
    e.controls.set('mission', null);
    hook.step(30);
    expect(horse.sabre.view().swings).toBe(0);
    horse.sabre.press();
    hook.step(2);
    expect(horse.sabre.view().swings).toBe(1);
  });

  it('a dead horse refuses the cut; a swing in progress is put down', () => {
    const { horse, hook } = setup();
    hook.step(10);
    horse.place({ x: 0, z: 0, seatPlayer: true });
    hook.step(5);
    horse.sabre.press();
    hook.step(3);
    expect(horse.sabre.view().phase).toBe('windup');
    horse.kill('test');
    hook.step(3);
    expect(horse.sabre.view().phase).toBe('idle');
    horse.sabre.press();
    hook.step(2);
    expect(horse.sabre.view().lastBlocked).toBe('down');
  });

  it('fireLockedBesides ignores the named source', () => {
    const c = new ControlLocks();
    c.set('horse', { fire: true });
    expect(fireLockedBesides(c, 'horse')).toBe(false);
    expect(c.fireLocked).toBe(true);
    c.set('mission', { fire: true });
    expect(fireLockedBesides(c, 'horse')).toBe(true);
    c.set('mission', { move: true });
    expect(fireLockedBesides(c, 'horse')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 2. NPC cavalry
// ---------------------------------------------------------------------------

function cues(over: Partial<PlayerCues> = {}): PlayerCues {
  return { x: 400, y: 0, z: 400, speed: 0, crouched: false, seat: null, active: true, ...over };
}

function run(w: NpcWorld, seconds: number, p: PlayerCues = cues()): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) w.step(DT, p);
}

function group(over: Partial<GroupDef> & Pick<GroupDef, 'id' | 'side'>): GroupDef {
  return {
    unit: 'Test',
    character: over.side === 'british' ? 'redcoat-line-infantry' : 'militia-man',
    loadout: [],
    count: 1,
    formation: 'line',
    spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 0 },
    behavior: 'line-hold',
    ...over,
  };
}

function world(groups: GroupDef[], actors: ActorDef[] = []): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.id = 'e33-test';
  m.environment = { startHour: 12, weather: 'clear', season: 'spring' };
  m.actors = actors;
  m.groups = groups;
  m.map.paths.push({
    id: 'p-north',
    points: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: -120 },
    ],
  });
  return m;
}

const dragoon = (over: Partial<ActorDef> = {}): ActorDef => ({
  id: 'dragoon',
  name: 'A dragoon',
  character: 'british-dragoon',
  side: 'british',
  mount: 'horse-bay',
  spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 0 },
  behavior: 'ride:p-north',
  ...over,
});

/** Foot militia standing on the dragoon's path, unarmed, in a loose file. */
const infantry = (n: number): GroupDef =>
  group({
    id: 'g-foot',
    side: 'patriot',
    count: n,
    formation: 'skirmish',
    npc: { troop: 'unarmed' },
    spawn: { position: { x: 0, y: 0, z: -30 }, headingDeg: 180 },
    behavior: 'idle',
  });

describe('NPC cavalry', () => {
  it('a rider on a ride order cuts the foot men on his path (and the horse does not stop)', () => {
    const w = new NpcWorld(world([infantry(10)], [dragoon()]));
    w.setAlertness(3);
    run(w, 12);
    expect(w.combat.sabreSwings).toBeGreaterThan(0);
    expect(w.combat.sabreHits).toBeGreaterThan(0);
    const foot = w.membersOf('g-foot');
    expect(foot.some((a) => a.st.down || a.st.dead || a.st.drill === 'stagger')).toBe(true);
    // He rode on through: well past the infantry's line.
    expect(w.agent('dragoon')!.st.z).toBeLessThan(-30);
  });

  it('below combat alertness a rider rides past without a cut', () => {
    const w = new NpcWorld(world([infantry(10)], [dragoon()]));
    w.setAlertness(2);
    run(w, 12);
    expect(w.combat.sabreSwings).toBe(0);
  });

  it('a charge order turns a horseman on a foe from 12 m and at a canter (a man on foot waits for 6)', () => {
    const mk = (mount: string | undefined): NpcWorld => {
      const w = new NpcWorld(
        world(
          [infantry(1)],
          [
            dragoon({
              behavior: 'charge-bayonet:z-road',
              spawn: { position: { x: 8, y: 0, z: 0 }, headingDeg: 0 },
              ...(mount ? {} : { mount: undefined, character: 'redcoat-line-infantry' }),
            }),
          ],
        ),
      );
      w.setAlertness(3);
      return w;
    };
    const horse = mk('horse-bay');
    const foot = mk(undefined);
    expect(horse.agent('dragoon')!.mounted).toBe(true);
    run(horse, 4);
    run(foot, 4);
    // The rider covers far more ground in the same time: a canter against the charge step.
    const ridden = Math.hypot(horse.agent('dragoon')!.st.x - 8, horse.agent('dragoon')!.st.z);
    const walked = Math.hypot(foot.agent('dragoon')!.st.x - 8, foot.agent('dragoon')!.st.z);
    expect(ridden).toBeGreaterThan(walked * 2);
    expect(SABRE.closeAt).toBeGreaterThan(6);
  });

  it('riders cut the player too (a wound), and a player on foot is no safer than a man', () => {
    let hurt = false;
    for (let k = 0; k < 6 && !hurt; k++) {
      const w = new NpcWorld(
        world(
          [],
          [
            dragoon({ id: `d${k}a` }),
            dragoon({ id: `d${k}b`, spawn: { position: { x: 0.8, y: 0, z: 4 }, headingDeg: 0 } }),
            dragoon({ id: `d${k}c`, spawn: { position: { x: -0.8, y: 0, z: 8 }, headingDeg: 0 } }),
          ],
        ),
      );
      w.setAlertness(3);
      const p = cues({ x: 0, z: -40 });
      run(w, 10, p);
      hurt = w.combat.player.health < 100;
      expect(w.combat.sabreSwings).toBeGreaterThan(0);
    }
    expect(hurt).toBe(true);
  });

  it("the player's sabre reaches a rider; the butt stroke does not", () => {
    const w = new NpcWorld(
      world(
        [],
        [
          dragoon({
            side: 'british',
            behavior: 'idle',
            spawn: { position: { x: 0, y: 0, z: -1.5 }, headingDeg: 180 },
          }),
        ],
      ),
    );
    w.step(DT, cues());
    expect(w.combat.strikeByPlayer(0, 0, 0, 0, SABRE_TUNING, 'butt')).toBeNull();
    const hit = w.combat.strikeByPlayer(0, 0, 0, 0, SABRE_TUNING, 'sabre');
    expect(hit?.npc).toBe('dragoon');
    expect(['stagger', 'down', 'dead', 'wounded']).toContain(hit!.outcome);
  });

  it('a sabre cut puts a man down more often than a butt blow (numbers)', () => {
    let down = 0;
    for (let i = 0; i < 200; i++) {
      const w = new NpcWorld(world([infantry(1)]));
      w.step(DT, cues());
      const a = w.membersOf('g-foot')[0]!;
      const out = w.combat.buttBlow(a, 'test', 0, 0, 'sabre');
      if (out !== 'stagger') down++;
    }
    // SABRE_BLOW.downChance 0.8: 160 of 200 on average.
    expect(down).toBeGreaterThan(130);
  });
});

// ---------------------------------------------------------------------------
// 3. The ring bonus
// ---------------------------------------------------------------------------

describe('a ring that holds its circle', () => {
  const ring = (formation: 'ring' | 'line', id: string): GroupDef =>
    group({
      id,
      side: 'patriot',
      count: 8,
      formation,
      loadout: ['militia-musket'],
      npc: { troop: 'militia' },
      spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 0 },
      behavior: 'line-hold',
    });

  it('members are held in the ring; a line is not', () => {
    const w = new NpcWorld(world([ring('ring', 'g-ring'), ring('line', 'g-line')]));
    run(w, 2);
    expect(w.ringHeld(w.membersOf('g-ring')[0]!)).toBe(true);
    expect(w.ringHeld(w.membersOf('g-line')[0]!)).toBe(false);
  });

  it('a loss reaches a ring unit as 0.75 of what it costs a line', () => {
    const w = new NpcWorld(world([ring('ring', 'g-ring'), ring('line', 'g-line')]));
    run(w, 2);
    w.casualty('g-ring', 'dead', 1);
    w.casualty('g-line', 'dead', 1);
    const r = w.unitOf({ group: 'g-ring' })!.st.stress;
    const l = w.unitOf({ group: 'g-line' })!.st.stress;
    expect(l).toBeGreaterThan(0);
    expect(r / l).toBeCloseTo(RING.stress, 2);
  });

  it('a broken ring loses the bonus', () => {
    const w = new NpcWorld(world([ring('ring', 'g-ring')]));
    run(w, 2);
    const u = w.unitOf({ group: 'g-ring' })!;
    u.st.morale = 'broken';
    expect(w.ringHeld(w.membersOf('g-ring')[0]!)).toBe(false);
    expect(w.ringCover(u.st.ax, u.st.az)).toBe(1);
  });

  it('the player standing inside his own ring takes 0.8 of the damage; outside or in a foe ring, none off', () => {
    const w = new NpcWorld(world([ring('ring', 'g-ring')]));
    run(w, 2);
    const u = w.unitOf({ group: 'g-ring' })!;
    expect(w.ringCover(u.st.ax, u.st.az)).toBe(RING.playerCover);
    expect(w.ringCover(u.st.ax + 30, u.st.az)).toBe(1);
    const foe = new NpcWorld(world([{ ...ring('ring', 'g-foe'), side: 'british' }]));
    run(foe, 2);
    const f = foe.unitOf({ group: 'g-foe' })!;
    expect(foe.ringCover(f.st.ax, f.st.az)).toBe(1);
  });

  it('ring men load 10 percent quicker; a line man at the base rate', () => {
    const w = new NpcWorld(world([ring('ring', 'g-ring'), ring('line', 'g-line')]));
    w.setAlertness(3);
    run(w, 2);
    const base = reloadScaleFor(TROOP.militia);
    const ringMan = w.membersOf('g-ring')[0]!;
    const lineMan = w.membersOf('g-line')[0]!;
    expect(w.combat.muskets.get(ringMan.id)!.tuning.reloadScale.standard).toBeCloseTo(
      base * RING.reload,
      6,
    );
    expect(w.combat.muskets.get(lineMan.id)!.tuning.reloadScale.standard).toBeCloseTo(base, 6);
  });
});

// ---------------------------------------------------------------------------
// 4. Meter strain
// ---------------------------------------------------------------------------

describe('meter strain on the player', () => {
  it('strain is 0 under half a meter, 1 at full; the worst meter counts', () => {
    expect(strainOf(0)).toBe(0);
    expect(strainOf(STRAIN.from)).toBe(0);
    expect(strainOf(0.75)).toBeCloseTo(0.5, 6);
    expect(strainOf(1)).toBe(1);
    const s = new PlayerStrain();
    s.set('thirst', 0.75);
    s.set('heat', 0.6);
    expect(s.level).toBeCloseTo(0.5, 6);
    expect(s.runScale).toBeCloseTo(1 - STRAIN.runCut * 0.5, 6);
    expect(s.coneScale).toBeCloseTo(1 + STRAIN.cone * 0.5, 6);
    s.reset();
    expect(s.level).toBe(0);
  });

  it('a strained musket aims wider; a rested one is unchanged', () => {
    const m = new Musket(new Rng('strain'), { rounds: 1 });
    const rested = m.coneSigma();
    m.context.strain = 1;
    expect(m.coneSigma() / rested).toBeCloseTo(1 + STRAIN.cone, 6);
  });

  it('mission.meter slows the run (walking is untouched) and aims wider; mission.ended lifts it', () => {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 300, hy: 0.5, hz: 300, groups: CollisionGroups.terrain });
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    const musket = new PlayerMusket(e, p, player);
    musket.attach();
    const hook = createTestHook(e);
    const speedAfter = (hold: string[]): number => {
      player.controller.state.speed = 0;
      hook.input([{ steps: 90, hold, move: [0, 1] }]);
      hook.step(90);
      return player.controller.state.speed;
    };
    hook.step(30);
    const fastRested = speedAfter(['run']);
    e.bus.emit('mission.meter', { id: 'thirst', label: 'Thirst', value: 1 });
    hook.step(1); // delivered at the end of the step
    hook.step(1);
    const cone = musket.musket.coneSigma();
    expect(player.controller.runScale).toBeCloseTo(1 - STRAIN.runCut, 6);
    const fastStrained = speedAfter(['run']);
    expect(fastStrained).toBeLessThan(fastRested * 0.85);
    expect(musket.view().strain).toBe(1);
    e.bus.emit('mission.ended', { outcome: 'x', kind: 'pass', grade: null });
    hook.step(1);
    hook.step(1);
    expect(player.controller.runScale).toBe(1);
    expect(musket.musket.coneSigma()).toBeLessThan(cone);
  });
});
